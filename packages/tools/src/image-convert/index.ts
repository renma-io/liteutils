import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  clamp,
  decodeImage,
  effectiveMime,
  encodeCanvas,
  exportFormat,
  EXTENSION_BY_FORMAT,
  formatBytes,
  ImageInputError,
  inspectImageDimensions,
  MIME_BY_FORMAT,
  requireImageFile,
  withSuffix,
  type DecodedImage,
  type ExportFormat,
} from "../_shared/image.ts"

type ConvertValues = ValuesOf<typeof meta.fields>

/** The old slider wrote a whole percent; the canvas wants a 0–1 fraction. */
export const qualityFraction = (quality: number): number => clamp(quality, 1, 100) / 100

export const conversionName = (fileName: string, extension: string): string =>
  withSuffix(fileName, "", extension)

export interface ConversionPlan {
  readonly format: ExportFormat
  readonly name: string
  readonly mime: string
  readonly quality: number
  /** JPEG has no alpha channel, so transparent pixels are flattened onto white. */
  readonly background: string | undefined
}

/**
 * The preset locks decide the format; this plan turns it into the one canvas
 * encode the page performs. PNG and WebP keep transparency, while every JPEG
 * output composites onto white.
 */
export const conversionPlan = (
  fileName: string,
  format: ExportFormat,
  quality: number,
): ConversionPlan => ({
  format,
  name: conversionName(fileName, EXTENSION_BY_FORMAT[format]),
  mime: MIME_BY_FORMAT[format],
  quality: qualityFraction(quality),
  background: format === "jpeg" ? "#FFFFFF" : undefined,
})

const AVIF_DECODE_ERROR =
  "This browser may not support AVIF decoding. Use a current Chrome, Edge, Firefox, or Safari, or export the photo as PNG, JPEG, or WebP in another app."

/**
 * AVIF support is a browser decoder feature, not something the page can add.
 * A failed decode on an AVIF file becomes an explicit, actionable notice
 * instead of a generic unreadable-file message.
 */
const decodeForConversion = async (file: File): Promise<DecodedImage> => {
  try {
    return await decodeImage(file)
  } catch (cause) {
    if (effectiveMime(file) === "image/avif") {
      throw new ImageInputError(`Could not decode ${file.name} as AVIF. ${AVIF_DECODE_ERROR}`)
    }
    throw cause
  }
}

const convert = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: ConvertValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to convert.")
  requireImageFile(file)
  const plan = conversionPlan(
    file.name,
    exportFormat(input.values.format, "webp"),
    input.values.quality,
  )
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeForConversion(file)
  try {
    abortIfNeeded(signal)
    progress(45, "Encoding image")
    const canvas = canvasFromImage(decoded, decoded.width, decoded.height, plan.background)
    const encoded = await encodeCanvas(canvas, plan.format, plan.quality)
    abortIfNeeded(signal)
    progress(90, "Writing file")
    const name = plan.name
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, new File([encoded.blob], name, { type: encoded.mime })),
        B.stats([
          ["Format", encoded.extension.toUpperCase()],
          ["Dimensions", `${decoded.width} × ${decoded.height}`],
          ["Size", `${formatBytes(file.size)} → ${formatBytes(encoded.blob.size)}`],
        ]),
      ],
      primaryText: `Converted ${file.name} (${formatBytes(file.size)}) to ${encoded.extension.toUpperCase()} (${formatBytes(encoded.blob.size)}).`,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Canvas conversion needs the browser's image decoders, so the port runs on
 * the main thread. The format/quality maths and output naming are the frozen
 * page's.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not convert this image", async () =>
      convert(input, ctx.progress, ctx.signal),
    ),
})
