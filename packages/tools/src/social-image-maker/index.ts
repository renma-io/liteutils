import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasBlob,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  formatBytes,
  guardCanvas,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { backgroundDescription, drawSocialImage, socialOutputName } from "./render.ts"

type SocialValues = ValuesOf<typeof meta.fields>

const generate = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: SocialValues
    readonly presetSlug: string
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file !== undefined) requireImageFile(file)
  const width = Math.round(input.values.width)
  const height = Math.round(input.values.height)
  guardCanvas(width, height)
  abortIfNeeded(signal)
  progress(8, "Preparing canvas")
  let decoded: Awaited<ReturnType<typeof decodeImage>> | undefined
  try {
    if (file !== undefined) {
      progress(20, "Reading photo")
      decoded = await decodeImage(file)
    }
    abortIfNeeded(signal)
    progress(45, "Drawing the image")
    const canvas = createCanvas(width, height)
    const context = context2d(canvas)
    drawSocialImage(context, input.values, width, height, decoded)
    abortIfNeeded(signal)
    progress(82, "Encoding PNG")
    const blob = await canvasBlob(canvas, "image/png")
    const name = socialOutputName(input.presetSlug, file?.name)
    const output = new File([blob], name, { type: "image/png" })
    progress(100, "Done")
    const source = file === undefined ? "no photo" : `${file.name} · ${input.values.fit}`
    return {
      blocks: [
        B.file(name, "image/png", output),
        B.stats([
          ["Size", `${width} × ${height} px`],
          ["Background", backgroundDescription(input.values)],
          ["Photo", source],
          ["Output", `${name} · ${formatBytes(output.size)}`],
        ]),
      ],
      primaryText:
        file === undefined
          ? `Generated ${name} at ${width} × ${height} with a ${input.values.backgroundStyle} background.`
          : `Generated ${name} at ${width} × ${height} from ${file.name} with a ${input.values.backgroundStyle} background.`,
    }
  } finally {
    decoded?.close()
  }
}

/**
 * Canvas text and gradients only exist on the main thread. The background
 * photo is optional: with no file the job still paints the chosen gradient or
 * solid colour and draws the text at the locked or custom dimensions.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not generate this image", async () =>
      generate(input, ctx.progress, ctx.signal),
    ),
})
