import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchImageInput,
  clamp,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  fileStem,
  guardCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { tileRects } from "./split.ts"

type SplitValues = ValuesOf<typeof meta.fields>

const splitImage = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: SplitValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to split.")
  requireImageFile(file)
  const columns = Math.round(clamp(input.values.columns, 1, 8))
  const rows = Math.round(clamp(input.values.rows, 1, 8))
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    const tiles = tileRects(decoded.width, decoded.height, columns, rows)
    const stem = fileStem(file.name) || "image"
    const outputs: Array<File> = []
    for (const [index, tile] of tiles.entries()) {
      abortIfNeeded(signal)
      progress(20 + Math.round((index / tiles.length) * 65), `Writing tile ${index + 1}`)
      guardCanvas(tile.width, tile.height)
      const canvas = createCanvas(tile.width, tile.height)
      const context = context2d(canvas)
      context.drawImage(
        decoded.source,
        tile.x,
        tile.y,
        tile.width,
        tile.height,
        0,
        0,
        tile.width,
        tile.height,
      )
      const encoded = await encodeCanvas(canvas, "png")
      const name = `${stem}-r${tile.row + 1}c${tile.column + 1}.png`
      outputs.push(new File([encoded.blob], name, { type: "image/png" }))
    }
    const totalBytes = outputs.reduce((sum, output) => sum + output.size, 0)
    progress(100, "Done")
    return {
      blocks: [
        ...outputs.map((output) => B.file(output.name, output.type, output)),
        B.stats([
          ["Source", `${decoded.width} × ${decoded.height} px`],
          ["Grid", `${columns} × ${rows}`],
          ["Tiles", String(outputs.length)],
          ["Total", `${(totalBytes / 1024).toFixed(1)} KB`],
        ]),
      ],
      primaryText: [
        `Split ${file.name} into ${tiles.length} tiles`,
        `Grid: ${columns} columns × ${rows} rows · source ${decoded.width} × ${decoded.height} px`,
        `Output: ${outputs.map((output) => output.name).join(", ")}`,
      ].join("\n"),
    }
  } finally {
    decoded.close()
  }
}

/** Canvas cropping and PNG encoding keep the splitter on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not split this image", async () =>
      splitImage(input, ctx.progress, ctx.signal),
    ),
})
