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

type ConvertValues = ValuesOf<typeof meta.fields>

/** The old slider wrote a whole percent; the canvas wants a 0–1 fraction. */
export const qualityFraction = (quality: number): number => clamp(quality, 1, 100) / 100

export const conversionName = (fileName: string, extension: string): string =>
  withSuffix(fileName, "", extension)

const convert = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: ConvertValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to convert.")
  requireImageFile(file)
  const format = exportFormat(input.values.format, "webp")
  const quality = qualityFraction(input.values.quality)
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    progress(45, "Encoding image")
    const canvas = canvasFromImage(
      decoded,
      decoded.width,
      decoded.height,
      format === "jpeg" ? "#FFFFFF" : undefined,
    )
    const encoded = await encodeCanvas(canvas, format, quality)
    abortIfNeeded(signal)
    progress(90, "Writing file")
    const name = conversionName(file.name, encoded.extension)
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
