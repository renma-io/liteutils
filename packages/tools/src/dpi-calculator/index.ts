import { B, defineCompute, fmt, type Block } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const INCHES_PER_UNIT: Readonly<Record<"in" | "cm" | "mm", number>> = {
  in: 1,
  cm: 1 / 2.54,
  mm: 1 / 25.4,
}

const UNIT_LABEL: Readonly<Record<"in" | "cm" | "mm", string>> = {
  in: "in",
  cm: "cm",
  mm: "mm",
}

const COMMON_SIZES = [
  [4, 6],
  [5, 7],
  [8, 10],
  [8.5, 11],
  [11, 14],
  [16, 20],
] as const

const trim = (value: number, digits = 2): string => {
  if (!Number.isFinite(value)) return "0"
  return String(Number(value.toFixed(digits)))
}

const round = (value: number): number => Math.round(value)

const megapixels = (width: number, height: number): string =>
  valueLabel((width * height) / 1_000_000)

const valueLabel = (value: number): string => `${trim(value, 2)} MP`

const invalid = (title: string, body: string): { readonly blocks: ReadonlyArray<Block> } => ({
  blocks: [B.notice("error", title, body)],
})

const sizeLabel = (width: number, height: number, unit: string): string =>
  `${trim(width)} × ${trim(height)} ${UNIT_LABEL[unit as "in" | "cm" | "mm"] ?? unit}`

const pixelLabel = (width: number, height: number): string =>
  `${round(width).toLocaleString("en-US")} × ${round(height).toLocaleString("en-US")} px`

const tooLarge = (width: number, height: number): boolean =>
  width > 100_000 || height > 100_000 || width * height > 1_000_000_000

export default defineCompute(meta, {
  compute: (values) => {
    const factor = INCHES_PER_UNIT[values.unit]
    const widthIn = values.printWidth * factor
    const heightIn = values.printHeight * factor
    if (!Number.isFinite(widthIn) || !Number.isFinite(heightIn) || widthIn <= 0 || heightIn <= 0) {
      return invalid(
        "The print size must be above zero.",
        "Enter a positive width and height, then choose the unit.",
      )
    }

    if (values.mode === "dpi") {
      if (!Number.isFinite(values.dpi) || values.dpi <= 0) {
        return invalid("The resolution must be above zero.", "Enter a DPI such as 300.")
      }
      const pixelWidth = widthIn * values.dpi
      const pixelHeight = heightIn * values.dpi
      if (tooLarge(pixelWidth, pixelHeight)) {
        return invalid(
          "That print would be too large to calculate safely.",
          "Reduce the print size or the DPI. The guard stops at 100,000 px per side and one billion pixels.",
        )
      }
      const rows = COMMON_SIZES.map(([width, height]) => [
        `${width} × ${height} in`,
        pixelLabel(width * values.dpi, height * values.dpi),
        megapixels(width * values.dpi, height * values.dpi),
      ])
      return {
        primaryText: pixelLabel(pixelWidth, pixelHeight),
        blocks: [
          B.metric("Pixel size", pixelLabel(pixelWidth, pixelHeight), {
            caption: `${trim(values.dpi, 0)} DPI · ${sizeLabel(values.printWidth, values.printHeight, values.unit)} · ${megapixels(pixelWidth, pixelHeight)}`,
          }),
          B.stats([
            ["Print size", sizeLabel(values.printWidth, values.printHeight, values.unit)],
            ["In inches", sizeLabel(widthIn, heightIn, "in")],
            ["Resolution", `${trim(values.dpi, 0)} DPI`],
            ["Megapixels", megapixels(pixelWidth, pixelHeight)],
            ["Uncompressed RGB", fmt.bytes(round(pixelWidth * pixelHeight * 3))],
            ["Aspect ratio", `${trim(values.printWidth / values.printHeight, 3)} : 1`],
          ]),
          B.table(
            [
              "Print size",
              { label: "Pixels at this DPI", align: "end" },
              { label: "Megapixels", align: "end" },
            ],
            rows,
            { title: "Common print sizes", csvName: "print-pixel-sizes.csv" },
          ),
        ],
      }
    }

    if (
      !Number.isFinite(values.pixelWidth) ||
      !Number.isFinite(values.pixelHeight) ||
      values.pixelWidth <= 0 ||
      values.pixelHeight <= 0
    ) {
      return invalid(
        "The pixel dimensions must be above zero.",
        "Enter the image width and height in pixels.",
      )
    }
    if (tooLarge(values.pixelWidth, values.pixelHeight)) {
      return invalid(
        "Those pixel dimensions are outside the safe range.",
        "The calculator handles up to 100,000 px per side and one billion pixels.",
      )
    }
    const horizontal = values.pixelWidth / widthIn
    const vertical = values.pixelHeight / heightIn
    const close = Math.abs(horizontal - vertical) / Math.max(horizontal, vertical) < 0.005
    const label = close
      ? `${trim(horizontal, 1)} DPI`
      : `${trim(horizontal, 1)} × ${trim(vertical, 1)} DPI`
    const rows = COMMON_SIZES.map(([width, height]) => {
      const byWidth = values.pixelWidth / width
      const byHeight = values.pixelHeight / height
      return [
        `${width} × ${height} in`,
        `${trim(byWidth, 1)} × ${trim(byHeight, 1)} DPI`,
        trim(Math.min(byWidth, byHeight), 1),
      ]
    })
    return {
      primaryText: label,
      blocks: [
        B.metric("Resolution", label, {
          caption: `${pixelLabel(values.pixelWidth, values.pixelHeight)} over ${sizeLabel(values.printWidth, values.printHeight, values.unit)}`,
        }),
        B.stats([
          ["Pixel size", pixelLabel(values.pixelWidth, values.pixelHeight)],
          ["Print size", sizeLabel(values.printWidth, values.printHeight, values.unit)],
          ["Megapixels", megapixels(values.pixelWidth, values.pixelHeight)],
          ["Horizontal", `${trim(horizontal, 1)} DPI`],
          ["Vertical", `${trim(vertical, 1)} DPI`],
          ["Uncompressed RGB", fmt.bytes(round(values.pixelWidth * values.pixelHeight * 3))],
        ]),
        B.table(
          [
            "Print size",
            { label: "Horizontal × vertical", align: "end" },
            { label: "Lower figure", align: "end" },
          ],
          rows,
          { title: "Effective DPI at other sizes", csvName: "effective-dpi.csv" },
        ),
        ...(close
          ? []
          : [
              B.notice(
                "warn",
                "The pixel and print ratios differ.",
                "The horizontal and vertical resolutions are not equal, so a print at this exact size will stretch or crop the image. Match the aspect ratios for a single clean DPI figure.",
              ),
            ]),
      ],
    }
  },
})
