import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  catchImageInput,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  guardCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
  type DecodedImage,
} from "../_shared/image.ts"
import { combineLayout, combineReceipt, type CombineDirection } from "./combine.ts"
import { meta } from "./meta.ts"

type CombineValues = ValuesOf<typeof meta.fields>

const pngName = (requested: string, fallback: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : fallback.replace(/\.[a-z0-9]+$/iu, "")}.png`
}

const render = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: CombineValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length < 2) {
    throw new ImageInputError("Choose at least two images to combine.")
  }
  const decoded: Array<DecodedImage> = []
  try {
    for (const [index, file] of input.files.entries()) {
      abortIfNeeded(signal)
      progress(Math.round((index / input.files.length) * 55), `Reading ${file.name}`)
      requireImageFile(file)
      decoded.push(await decodeImage(file))
    }
    const direction: CombineDirection =
      input.values.direction === "vertical" ? "vertical" : "horizontal"
    const layout = combineLayout({
      sizes: decoded.map((image) => ({ width: image.width, height: image.height })),
      direction,
      gap: input.values.gap,
      margin: input.values.margin,
      align: input.values.align,
    })
    guardCanvas(layout.width, layout.height)
    abortIfNeeded(signal)
    progress(65, "Composing the canvas")
    const canvas = createCanvas(layout.width, layout.height)
    const context = context2d(canvas)
    context.fillStyle = input.values.background
    context.fillRect(0, 0, layout.width, layout.height)
    for (const [index, image] of decoded.entries()) {
      const placement = layout.placements[index]
      if (placement === undefined) continue
      context.drawImage(image.source, placement.x, placement.y, placement.width, placement.height)
    }
    abortIfNeeded(signal)
    progress(85, "Encoding PNG")
    const encoded = await encodeCanvas(canvas, "png")
    const name = pngName(input.values.outputName, "combined.png")
    const receipt = combineReceipt({
      direction,
      count: decoded.length,
      width: layout.width,
      height: layout.height,
      outputName: name,
      outputBytes: encoded.blob.size,
    })
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, encoded.blob),
        B.stats([
          ["Images", String(decoded.length)],
          ["Canvas", `${layout.width} × ${layout.height} px`],
          ["Direction", direction === "horizontal" ? "Side by side" : "Top to bottom"],
          ["Output", `${name} · ${encoded.blob.size} B`],
        ]),
        B.text(receipt),
      ],
      primaryText: receipt,
    }
  } finally {
    for (const image of decoded) image.close()
  }
}

/**
 * Compositing is a main-thread canvas job, like the other image transforms.
 * Every input keeps its pixels; only the canvas and gaps are new.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not combine these images", async () =>
      render(input, ctx.progress, ctx.signal),
    ),
})
