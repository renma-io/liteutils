import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  clamp,
  decodeImage,
  encodeCanvas,
  exportFormat,
  formatBytes,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"

type CompressValues = ValuesOf<typeof meta.fields>

/** The frozen receipt wording for the output/source size change. */
export const compressionChangeLabel = (sourceBytes: number, outputBytes: number): string => {
  const change = sourceBytes > 0 ? (1 - outputBytes / sourceBytes) * 100 : 0
  if (change >= 0.05) return `${Math.round(change)}% smaller`
  if (change <= -0.05) return `${Math.round(Math.abs(change))}% larger`
  return "about the same size"
}

/** Whole-percent slider value → canvas quality fraction. */
export const compressionQuality = (quality: number): number => clamp(quality, 1, 100) / 100

/** Longest-side cap; 0 keeps the source dimensions. */
export const optimizedSize = (
  width: number,
  height: number,
  maxSide: number,
): { readonly width: number; readonly height: number } => {
  const side = Math.round(maxSide)
  const longest = Math.max(width, height)
  if (side <= 0 || longest <= side) return { width, height }
  const scale = side / longest
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

const compress = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: CompressValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to compress.")
  requireImageFile(file)
  const format = exportFormat(input.values.format, "webp")
  const quality = compressionQuality(input.values.quality)
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    progress(45, "Encoding image")
    const target = optimizedSize(decoded.width, decoded.height, input.values.maxSide)
    const canvas = canvasFromImage(
      decoded,
      target.width,
      target.height,
      format === "jpeg" ? "#FFFFFF" : undefined,
    )
    const encoded = await encodeCanvas(canvas, format, quality)
    abortIfNeeded(signal)
    progress(90, "Writing file")
    const name = withSuffix(file.name, "-compressed", encoded.extension)
    const changeLabel = compressionChangeLabel(file.size, encoded.blob.size)
    const detail =
      format === "png"
        ? "PNG keeps every pixel lossless, so the quality slider is ignored"
        : `${encoded.extension.toUpperCase()} at ${Math.round(quality * 100)}% quality`
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, new File([encoded.blob], name, { type: encoded.mime })),
        B.stats([
          ["Before", formatBytes(file.size)],
          ["After", formatBytes(encoded.blob.size)],
          ["Change", changeLabel],
          ["Dimensions", `${target.width} × ${target.height} px`],
        ]),
      ],
      primaryText: `${formatBytes(file.size)} → ${formatBytes(encoded.blob.size)} (${changeLabel}) · ${detail}.`,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Canvas compression needs the browser decoders, so the port runs on the main
 * thread. The frozen clamp, suffix and before/after receipt are preserved.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not compress this image", async () =>
      compress(input, ctx.progress, ctx.signal),
    ),
})
