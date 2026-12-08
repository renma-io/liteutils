import { B, defineJob, fmt } from "@liteutils/toolkit"
import {
  inspectImageMetadata,
  ORIENTATION_LABELS,
  type ImageMetadataReport,
} from "../_shared/exif.ts"
import { readWholeFile } from "../_shared/files.ts"
import {
  catchImageInput,
  decodeImage,
  ImageInputError,
  inspectImageDimensions,
} from "../_shared/image.ts"
import { meta } from "./meta.ts"

const gcd = (left: number, right: number): number => {
  let a = Math.abs(left)
  let b = Math.abs(right)
  while (b > 0) {
    const next = a % b
    a = b
    b = next
  }
  return a
}

/** A reduced ratio such as 16:9, or "unknown" for a zero dimension. */
export const aspectRatio = (width: number, height: number): string => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return "unknown"
  }
  const wholeWidth = Math.round(width)
  const wholeHeight = Math.round(height)
  const divisor = gcd(wholeWidth, wholeHeight) || 1
  return `${wholeWidth / divisor}:${wholeHeight / divisor}`
}

export const megapixels = (width: number, height: number): string =>
  String(Math.round((width * height * 100) / 1_000_000) / 100)

/** The one-line answer shared by the metric caption and primary text. */
export const dimensionSummary = (width: number, height: number): string =>
  `${width} × ${height} px · ${megapixels(width, height)} MP · ${aspectRatio(width, height)}`

const round = (value: number, digits: number): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export interface MetadataReceipt {
  readonly file: string
  readonly bytes: number
  readonly mime: string
  readonly format: string
  readonly dimensions: {
    readonly width: number
    readonly height: number
    readonly megapixels: number
  } | null
  readonly metadata: Readonly<Record<string, unknown>>
  readonly pngText?: Readonly<Record<string, string>>
  readonly warnings?: ReadonlyArray<string>
}

/** Build the JSON receipt without reading a File, so the shape stays testable. */
export const metadataReceipt = (
  file: { readonly name: string; readonly size: number; readonly type: string },
  report: ImageMetadataReport,
): MetadataReceipt => {
  const { exif } = report
  const metadata: Record<string, unknown> = {}
  if (exif.make !== undefined) metadata["make"] = exif.make
  if (exif.model !== undefined) metadata["model"] = exif.model
  if (exif.capturedAt !== undefined) metadata["capturedAt"] = exif.capturedAt
  if (exif.dateTime !== undefined) metadata["dateTime"] = exif.dateTime
  if (exif.orientation !== undefined) {
    metadata["orientation"] =
      `${exif.orientation} (${ORIENTATION_LABELS[exif.orientation] ?? "unknown"})`
  }
  if (exif.gps !== undefined) metadata["gps"] = exif.gps
  const warnings = [...report.warnings]
  if (exif.gps?.latitude !== undefined || exif.gps?.longitude !== undefined) {
    warnings.push(
      "GPS coordinates are embedded in this image. Remove the metadata before sharing it.",
    )
  }
  return {
    file: file.name,
    bytes: file.size,
    mime: file.type || "unknown",
    format: report.format,
    dimensions:
      report.width === undefined || report.height === undefined
        ? null
        : {
            width: report.width,
            height: report.height,
            megapixels: round((report.width * report.height) / 1_000_000, 2),
          },
    metadata,
    ...(report.pngText === undefined ? {} : { pngText: report.pngText }),
    ...(warnings.length === 0 ? {} : { warnings }),
  }
}

const isJpeg = (bytes: Uint8Array): boolean =>
  bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8

const isPng = (bytes: Uint8Array): boolean =>
  bytes.length >= 8 && bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71

const dimensionsResult = async (file: File, progress: (pct: number, stage: string) => void) => {
  progress(20, `Reading ${file.name}`)
  const decoded = await decodeImage(file)
  try {
    progress(80, "Measuring")
    const summary = dimensionSummary(decoded.width, decoded.height)
    return {
      primaryText: summary,
      blocks: [
        B.metric("Dimensions", `${decoded.width} × ${decoded.height} px`, {
          caption: `${megapixels(decoded.width, decoded.height)} MP · ${aspectRatio(decoded.width, decoded.height)}`,
        }),
        B.stats([
          ["Width", `${decoded.width} px`],
          ["Height", `${decoded.height} px`],
          ["Aspect ratio", aspectRatio(decoded.width, decoded.height)],
          ["Megapixels", `${megapixels(decoded.width, decoded.height)} MP`],
          ["File size", fmt.bytes(file.size)],
        ]),
      ],
    }
  } finally {
    decoded.close()
  }
}

const metadataResult = async (file: File, progress: (pct: number, stage: string) => void) => {
  progress(20, `Reading ${file.name}`)
  const bytes = await readWholeFile(file)
  let receipt: MetadataReceipt
  if (isJpeg(bytes) || isPng(bytes)) {
    let report: ImageMetadataReport
    try {
      report = await inspectImageMetadata(bytes)
    } catch (cause) {
      throw new ImageInputError(
        cause instanceof Error ? cause.message : "The metadata could not be read.",
      )
    }
    receipt = metadataReceipt(file, report)
  } else {
    const decoded = await decodeImage(file)
    try {
      receipt = {
        file: file.name,
        bytes: file.size,
        mime: file.type || "unknown",
        format: "unknown",
        dimensions: {
          width: decoded.width,
          height: decoded.height,
          megapixels: round((decoded.width * decoded.height) / 1_000_000, 2),
        },
        metadata: {},
        warnings: [
          "Metadata reading supports JPEG and PNG. Only the dimensions are shown for this format.",
        ],
      }
    } finally {
      decoded.close()
    }
  }
  const text = JSON.stringify(receipt, null, 2)
  const warnings = receipt.warnings ?? []
  progress(100, "Done")
  return {
    primaryText: text,
    blocks: [
      B.code("json", text, { fileName: "image-metadata.json" }),
      B.stats([
        ["Format", receipt.format],
        [
          "Dimensions",
          receipt.dimensions === null
            ? "unknown"
            : `${receipt.dimensions.width} × ${receipt.dimensions.height}`,
        ],
        ["Metadata fields", String(Object.keys(receipt.metadata).length)],
        ["Warnings", String(warnings.length)],
      ]),
      ...(receipt.metadata["gps"] === undefined
        ? []
        : [
            B.notice(
              "warn",
              "This image contains GPS coordinates.",
              "Remove the metadata before posting the original photo publicly.",
            ),
          ]),
    ],
  }
}

export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not inspect this image", async () => {
      const file = input.files[0]
      if (file === undefined) throw new ImageInputError("Choose an image to inspect.")
      return input.presetSlug === "image-dimensions"
        ? dimensionsResult(file, ctx.progress)
        : metadataResult(file, ctx.progress)
    }),
})
