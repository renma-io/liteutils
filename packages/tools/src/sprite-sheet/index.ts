import { B, defineJob, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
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
import { atlasJson, spriteGeometry, uniqueNames } from "./layout.ts"

type SpriteValues = ValuesOf<typeof meta.fields>

const MAX_FRAMES = 60

const outputPngName = (requested: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : "spritesheet"}.png`
}

const drawFrame = (
  context: CanvasRenderingContext2D,
  image: DecodedImage,
  x: number,
  y: number,
  cell: number,
  fit: "contain" | "cover",
): void => {
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  if (fit === "cover") {
    const scale = Math.max(cell / image.width, cell / image.height)
    const width = image.width * scale
    const height = image.height * scale
    context.save()
    context.beginPath()
    context.rect(x, y, cell, cell)
    context.clip()
    context.drawImage(image.source, x + (cell - width) / 2, y + (cell - height) / 2, width, height)
    context.restore()
    return
  }
  const scale = Math.min(cell / image.width, cell / image.height)
  const width = Math.max(1, Math.round(image.width * scale))
  const height = Math.max(1, Math.round(image.height * scale))
  context.drawImage(
    image.source,
    x + Math.round((cell - width) / 2),
    y + Math.round((cell - height) / 2),
    width,
    height,
  )
}

const packSheet = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: SpriteValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) throw new ImageInputError("Choose at least one image to pack.")
  if (input.files.length > MAX_FRAMES) {
    throw new ImageInputError(
      `Sprite sheets take up to ${MAX_FRAMES} images at once. Split the set into fewer frames.`,
    )
  }
  const names = uniqueNames(input.files)
  const geometry = spriteGeometry(
    names,
    input.values.columns,
    input.values.cellSize,
    input.values.padding,
  )
  guardCanvas(geometry.width, geometry.height)
  const decoded: Array<DecodedImage> = []
  try {
    for (const [index, file] of input.files.entries()) {
      abortIfNeeded(signal)
      progress(Math.round((index / input.files.length) * 45), `Reading ${file.name}`)
      requireImageFile(file)
      decoded.push(await decodeImage(file))
    }
    abortIfNeeded(signal)
    progress(55, "Packing the sheet")
    const canvas = createCanvas(geometry.width, geometry.height)
    const context = context2d(canvas)
    if (input.values.background !== "transparent") {
      context.fillStyle = input.values.background
      context.fillRect(0, 0, geometry.width, geometry.height)
    }
    for (const [index, image] of decoded.entries()) {
      const frame = geometry.frames[index]
      if (frame === undefined) continue
      drawFrame(context, image, frame.x, frame.y, geometry.cell, input.values.fit)
    }
    abortIfNeeded(signal)
    progress(86, "Encoding PNG")
    const encoded = await encodeCanvas(canvas, "png")
    const name = outputPngName(input.values.outputName)
    progress(100, "Done")
    const blocks: Array<Block> = [
      B.file(name, encoded.mime, encoded.blob),
      B.stats([
        ["Frames", String(decoded.length)],
        [
          "Grid",
          `${Math.max(1, Math.min(16, Math.round(input.values.columns)))} × ${geometry.rows}`,
        ],
        ["Cell", `${geometry.cell} × ${geometry.cell} px`],
        ["Sheet", `${geometry.width} × ${geometry.height} px`],
      ]),
    ]
    if (input.values.atlas) {
      blocks.push(B.code("json", atlasJson(geometry), { fileName: "spritesheet.json" }))
    }
    return {
      blocks,
      primaryText: [
        `Packed ${decoded.length} frame${decoded.length === 1 ? "" : "s"} into ${name}`,
        `Grid: ${Math.max(1, Math.min(16, Math.round(input.values.columns)))} columns × ${geometry.rows} rows · cell ${geometry.cell} px`,
        `Sheet: ${geometry.width} × ${geometry.height} px · padding ${input.values.padding} px`,
        ...(input.values.atlas ? ["Atlas JSON included in the result."] : []),
      ].join("\n"),
    }
  } finally {
    for (const image of decoded) image.close()
  }
}

/** Canvas packing keeps the sheet on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not pack this sprite sheet", async () =>
      packSheet(input, ctx.progress, ctx.signal),
    ),
})
