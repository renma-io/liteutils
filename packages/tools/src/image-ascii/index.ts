import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  context2d,
  decodeImage,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { asciiFromPixels } from "./ascii.ts"

type AsciiValues = ValuesOf<typeof meta.fields>

const SAMPLE_SIDE = 800

const toAscii = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: AsciiValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to convert.")
  requireImageFile(file)
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    const scale = Math.min(1, SAMPLE_SIDE / Math.max(decoded.width, decoded.height))
    const width = Math.max(1, Math.round(decoded.width * scale))
    const height = Math.max(1, Math.round(decoded.height * scale))
    progress(40, "Sampling pixels")
    const canvas = canvasFromImage(decoded, width, height)
    const data = context2d(canvas, true).getImageData(0, 0, width, height).data
    if (data.every((value, index) => index % 4 !== 3 || value === 0)) {
      throw new ImageInputError(
        "That image is fully transparent, so there are no pixels to sample.",
      )
    }
    const art = asciiFromPixels(data, width, height, {
      columns: input.values.columns,
      charset: input.values.charset,
      invert: input.values.invert,
      aspect: input.values.aspect,
    })
    abortIfNeeded(signal)
    progress(100, "Done")
    return {
      primaryText: art.text,
      blocks: [
        B.code("text", art.text, { fileName: "ascii-art.txt" }),
        B.stats([
          ["Characters", `${art.columns} × ${art.rows}`],
          ["Character set", input.values.charset],
          ["Source", `${decoded.width} × ${decoded.height} px`],
        ]),
      ],
    }
  } finally {
    decoded.close()
  }
}

/** Canvas sampling keeps the conversion on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not turn this image into ASCII", async () =>
      toAscii(input, ctx.progress, ctx.signal),
    ),
})
