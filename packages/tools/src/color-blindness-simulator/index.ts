import { B, defineCompute } from "@liteutils/toolkit"
import {
  colorOf,
  formatHex,
  parseColor,
  srgbToLinear,
  type RgbaColor,
} from "../_shared/color.ts"
import { meta } from "./meta.ts"

type ColorBlindness = "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia"

const TYPES: ReadonlyArray<ColorBlindness> = [
  "protanopia",
  "deuteranopia",
  "tritanopia",
  "achromatopsia",
]

const DEFICIENCY_MATRIX: Readonly<
  Record<Exclude<ColorBlindness, "achromatopsia">, ReadonlyArray<number>>
> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
}

const linearToSrgb = (value: number): number =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055

export const simulateColor = (color: RgbaColor, type: ColorBlindness): RgbaColor => {
  const r = srgbToLinear(color.r)
  const g = srgbToLinear(color.g)
  const b = srgbToLinear(color.b)
  if (type === "achromatopsia") {
    const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const encoded = linearToSrgb(gray) * 255
    return colorOf(encoded, encoded, encoded, color.a)
  }
  const matrix = DEFICIENCY_MATRIX[type]
  const red = (matrix[0] ?? 0) * r + (matrix[1] ?? 0) * g + (matrix[2] ?? 0) * b
  const green = (matrix[3] ?? 0) * r + (matrix[4] ?? 0) * g + (matrix[5] ?? 0) * b
  const blue = (matrix[6] ?? 0) * r + (matrix[7] ?? 0) * g + (matrix[8] ?? 0) * b
  return colorOf(
    linearToSrgb(red) * 255,
    linearToSrgb(green) * 255,
    linearToSrgb(blue) * 255,
    color.a,
  )
}

const COLOR_TOKEN_PATTERN = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|hsv|hsb|oklch)\([^)]*\)/gu

export const parseColorList = (value: string): ReadonlyArray<RgbaColor> => {
  const matches = value.match(COLOR_TOKEN_PATTERN) ?? []
  if (matches.length > 0) {
    return matches.flatMap((match) => {
      const parsed = parseColor(match)
      return parsed === undefined ? [] : [parsed]
    })
  }
  return value
    .split(/[\s,;/]+/u)
    .flatMap((token) => {
      const parsed = parseColor(token)
      return parsed === undefined ? [] : [parsed]
    })
}

const errorNotice = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const colors = parseColorList(values.text)
    if (colors.length === 0) {
      return errorNotice(
        "Paste at least one color to preview.",
        "Use a HEX, RGB, HSL, HSV or OKLCH value, one per line or separated by commas.",
      )
    }
    const selected =
      values.simulation === "all" ? TYPES : TYPES.filter((type) => type === values.simulation)
    const types = selected.length === 0 ? TYPES : selected
    const swatch = (color: RgbaColor): string => `${"█".repeat(4)} ${formatHex(color)}`
    const text = [
      `Color blind preview · ${colors.length} color${colors.length === 1 ? "" : "s"}`,
      "Approximate simulation in linear RGB",
      "",
      ...colors.flatMap((color, index) => [
        `${index + 1}. Original ${formatHex(color)}`,
        `   original       ${swatch(color)}`,
        ...types.map((type) => `   ${type.padEnd(14)} ${swatch(simulateColor(color, type))}`),
        "",
      ]),
      "Hex values are copyable. Check text and UI labels, not color alone.",
    ].join("\n")

    return {
      primaryText: text,
      blocks: [
        B.code("text", text, { fileName: "color-blindness.txt" }),
        B.swatches(
          colors.flatMap((color, index) => [
            { value: formatHex(color), label: `Original ${index + 1}` },
            ...types.map((type) => ({
              value: formatHex(simulateColor(color, type)),
              label: `${type} ${index + 1}`,
            })),
          ]),
        ),
        B.table(
          ["Original", ...types],
          colors.map((color) => [
            formatHex(color),
            ...types.map((type) => formatHex(simulateColor(color, type))),
          ]),
        ),
      ],
    }
  },
})
