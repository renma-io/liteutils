import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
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
  inkFor,
  inspectImageDimensions,
  requireImageFile,
  type DecodedImage,
} from "../_shared/image.ts"
import { coverSourceRect, fitLabel, sheetGeometry } from "./layout.ts"

type ContactSheetValues = ValuesOf<typeof meta.fields>

const MAX_IMAGES = 40

const pngName = (requested: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : "contact-sheet"}.png`
}

const makeSheet = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: ContactSheetValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0)
    throw new ImageInputError("Choose at least one image for the sheet.")
  if (input.files.length > MAX_IMAGES) {
    throw new ImageInputError(
      `Contact Sheet takes up to ${MAX_IMAGES} images at once. Split the folder into smaller runs.`,
    )
  }
  const title = input.values.title.trim()
  const columns = Math.round(input.values.columns)
  const cellSize = Math.round(input.values.cellSize)
  const geometry = sheetGeometry({
    count: input.files.length,
    columns,
    cellSize,
    gap: input.values.gap,
    padding: input.values.padding,
    labels: input.values.labels,
    title: title.length > 0,
  })
  guardCanvas(geometry.width, geometry.height)

  const decoded: Array<DecodedImage> = []
  try {
    for (const [index, file] of input.files.entries()) {
      abortIfNeeded(signal)
      progress(Math.round((index / input.files.length) * 50), `Reading ${file.name}`)
      requireImageFile(file)
      decoded.push(await decodeImage(file))
    }
    abortIfNeeded(signal)
    progress(60, "Laying out the sheet")
    const canvas = createCanvas(geometry.width, geometry.height)
    const context = context2d(canvas)
    context.fillStyle = input.values.background
    context.fillRect(0, 0, geometry.width, geometry.height)
    context.fillStyle = inkFor(input.values.background)

    if (title.length > 0) {
      context.font = '600 22px "Public Sans", system-ui, sans-serif'
      context.textBaseline = "alphabetic"
      context.fillText(
        fitLabel(
          title,
          geometry.width - input.values.padding * 2,
          (value) => context.measureText(value).width,
        ),
        input.values.padding,
        input.values.padding + 28,
      )
    }

    for (const [index, image] of decoded.entries()) {
      abortIfNeeded(signal)
      const cell = geometry.cells[index]
      if (cell === undefined) continue
      const source = coverSourceRect(image.width, image.height, cellSize)
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = "high"
      context.drawImage(
        image.source,
        source.x,
        source.y,
        source.width,
        source.height,
        cell.x,
        cell.y,
        cellSize,
        cellSize,
      )
      if (input.values.labels) {
        context.font = '12px "Public Sans", system-ui, sans-serif'
        context.fillStyle = inkFor(input.values.background)
        const label = fitLabel(
          input.files[index]?.name ?? `image-${index + 1}`,
          cellSize,
          (value) => context.measureText(value).width,
        )
        context.fillText(label, cell.x, cell.y + cellSize + 15)
      }
    }

    abortIfNeeded(signal)
    progress(88, "Encoding PNG")
    const encoded = await encodeCanvas(canvas, "png")
    const name = pngName(input.values.outputName)
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, encoded.blob),
        B.stats([
          ["Images", String(decoded.length)],
          ["Grid", `${columns} × ${geometry.rows}`],
          ["Canvas", `${geometry.width} × ${geometry.height} px`],
          ["Output", `${name} · ${encoded.blob.size.toLocaleString("en-US")} bytes`],
        ]),
      ],
      primaryText: [
        `Contact sheet of ${decoded.length} image${decoded.length === 1 ? "" : "s"}`,
        `Grid: ${columns} columns × ${geometry.rows} rows · ${geometry.width} × ${geometry.height} px`,
        `Title: ${title.length > 0 ? title : "none"} · labels ${input.values.labels ? "on" : "off"}`,
        `Output: ${name} (${(encoded.blob.size / 1024).toFixed(1)} KB)`,
      ].join("\n"),
    }
  } finally {
    for (const image of decoded) image.close()
  }
}

/** Canvas compositing and image decoding keep the sheet on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not build this contact sheet", async () =>
      makeSheet(input, ctx.progress, ctx.signal),
    ),
})
