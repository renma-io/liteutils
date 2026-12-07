import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasBlob,
  canvasFromImage,
  catchImageInput,
  context2d,
  decodeImage,
  formatBytes,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { applyEffect, effectLabel, effectOutputName } from "./effects.ts"

type EffectValues = ValuesOf<typeof meta.fields>

const apply = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: EffectValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to apply an effect to.")
  requireImageFile(file)
  const label = effectLabel(input.values.effect)
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    progress(35, `Applying ${label.toLowerCase()}`)
    const canvas = canvasFromImage(decoded, decoded.width, decoded.height)
    const context = context2d(canvas, true)
    const frame = context.getImageData(0, 0, decoded.width, decoded.height)
    applyEffect(frame.data, decoded.width, decoded.height, input.values)
    abortIfNeeded(signal)
    progress(80, "Writing PNG")
    context.putImageData(frame, 0, 0)
    const blob = await canvasBlob(canvas, "image/png")
    const name = effectOutputName(file.name, input.values.effect)
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, "image/png", new File([blob], name, { type: "image/png" })),
        B.stats([
          ["Effect", label],
          ["Dimensions", `${decoded.width} × ${decoded.height}`],
          ["Size", `${formatBytes(file.size)} → ${formatBytes(blob.size)}`],
        ]),
      ],
      primaryText: `Applied ${label} to ${file.name} and saved ${name}.`,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Canvas decoding and pixel work are browser-only, so the job runs on the main
 * thread. All twenty presets share the same pure effect pipeline; the narrow
 * pages lock only the `effect` field.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not apply this effect", async () =>
      apply(input, ctx.progress, ctx.signal),
    ),
})
