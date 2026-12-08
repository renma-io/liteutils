import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  baseName,
  catchPdfInput,
  parsePageList,
  pdfInputError,
  requirePdfFile,
} from "../_shared/pdf.ts"
import { closePdf, loadPdfJs, openPdf } from "../_shared/pdfRender.ts"
import {
  abortIfNeeded,
  context2d,
  createCanvas,
  encodeCanvas,
  exportFormat,
  guardCanvas,
} from "../_shared/image.ts"
import { imageFileName, rasterToRgba, type PdfRaster } from "./images.ts"

type PdfImagesValues = ValuesOf<typeof meta.fields>

const MAX_IMAGES = 100
const MAX_PIXELS = 40_000_000

interface PdfObjectsLike {
  get: (
    id: string,
    callback?: (value: unknown) => void,
    errorCallback?: (error: unknown) => void,
  ) => unknown
}

const resolveObject = (objects: PdfObjectsLike, id: string): Promise<unknown> =>
  new Promise((resolve, reject) => {
    try {
      objects.get(
        id,
        (value) => resolve(value),
        (error) => reject(error),
      )
    } catch (cause) {
      reject(cause)
    }
  })

const isRaster = (value: unknown): value is PdfRaster => {
  if (typeof value !== "object" || value === null) return false
  const record = value as Record<string, unknown>
  return typeof record["width"] === "number" && typeof record["height"] === "number"
}

const safePrefix = (value: string): string =>
  value
    .trim()
    .replace(/[^a-z0-9-_]+/giu, "-")
    .replace(/^-+|-+$/gu, "") || "image"

const extract = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: PdfImagesValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const source = input.files[0]
  if (source === undefined) return pdfInputError("Stage a PDF to extract images from.")
  const file = requirePdfFile(source)
  const format = exportFormat(input.values.format, "png")
  const quality = input.values.quality / 100
  const prefix = safePrefix(input.values.prefix)
  const stem = baseName(file.name) || "document"
  const opened = await openPdf(file)
  try {
    const pages = parsePageList(input.values.pages, opened.document.numPages, true)
    const pdfjs = await loadPdfJs()
    const files: Array<File> = []
    const rows: Array<ReadonlyArray<string>> = []
    let scanned = 0
    let skipped = 0
    for (const [pageIndex, pageNumber] of pages.entries()) {
      abortIfNeeded(signal)
      progress(
        Math.round((pageIndex / pages.length) * 80),
        `Reading page ${pageNumber + 1} of ${opened.document.numPages}`,
      )
      const page = await opened.document.getPage(pageNumber + 1)
      const operators = await page.getOperatorList()
      const seen = new Set<string>()
      let pageImages = 0
      for (const [opIndex, fn] of operators.fnArray.entries()) {
        abortIfNeeded(signal)
        const args = operators.argsArray[opIndex] ?? []
        let raster: PdfRaster | undefined
        let key: string | undefined
        if (fn === pdfjs.OPS.paintInlineImageXObject) {
          const inline = args[0]
          if (isRaster(inline)) raster = inline
          key = `inline:${opIndex}`
        } else if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintImageXObjectRepeat) {
          const objId = args[0]
          if (typeof objId === "string") {
            key = objId
            const object = await resolveObject(page.objs as unknown as PdfObjectsLike, objId)
            if (isRaster(object)) raster = object
          }
        }
        if (raster === undefined || key === undefined || seen.has(key)) continue
        seen.add(key)
        const minSide = Math.max(0, Math.round(input.values.minSize))
        if (raster.width < minSide || raster.height < minSide) {
          skipped += 1
          continue
        }
        if (files.length >= MAX_IMAGES) {
          skipped += 1
          continue
        }
        if (raster.width * raster.height > MAX_PIXELS) {
          skipped += 1
          continue
        }
        try {
          guardCanvas(raster.width, raster.height)
          const canvas = createCanvas(Math.round(raster.width), Math.round(raster.height))
          const context = context2d(canvas)
          if (
            raster.bitmap !== undefined &&
            typeof ImageBitmap !== "undefined" &&
            raster.bitmap instanceof ImageBitmap
          ) {
            context.drawImage(raster.bitmap, 0, 0)
          } else {
            const rgba = rasterToRgba(raster)
            if (rgba === undefined) {
              skipped += 1
              continue
            }
            context.putImageData(
              new ImageData(rgba, Math.round(raster.width), Math.round(raster.height)),
              0,
              0,
            )
          }
          const encoded = await encodeCanvas(canvas, format, quality)
          pageImages += 1
          const name = imageFileName(stem, prefix, pageNumber + 1, pageImages, encoded.extension)
          files.push(new File([encoded.blob], name, { type: encoded.mime }))
          rows.push([
            String(pageNumber + 1),
            name,
            `${Math.round(raster.width)} × ${Math.round(raster.height)}`,
            fmt.bytes(encoded.blob.size),
          ])
        } catch (cause) {
          if (signal.aborted) throw cause
          skipped += 1
        }
      }
      scanned += 1
      page.cleanup()
    }
    const totalBytes = files.reduce((sum, output) => sum + output.size, 0)
    progress(100, "Done")
    const stats = B.stats([
      ["Pages scanned", String(scanned)],
      ["Images found", String(files.length)],
      ["Skipped", String(skipped)],
      ["Total", fmt.bytes(totalBytes)],
    ])
    if (files.length === 0) {
      return {
        blocks: [
          B.notice(
            "info",
            "No embedded images found",
            "This PDF may contain only text or vector art. Use PDF to Images to render the pages instead.",
          ),
          stats,
        ],
        primaryText: [
          `No embedded images found in ${file.name}`,
          `Pages scanned: ${scanned} · skipped: ${skipped}`,
          "The page may contain only text or vector art; PDF to Images can render it.",
        ].join("\n"),
      }
    }
    return {
      blocks: [
        ...files.map((output) => B.file(output.name, output.type, output)),
        stats,
        B.table(["Page", "File", "Size", "Bytes"], rows),
      ],
      primaryText: [
        `Extracted ${files.length} image${files.length === 1 ? "" : "s"} from ${file.name}`,
        `Pages scanned: ${scanned} · skipped: ${skipped} · total ${fmt.bytes(totalBytes)}`,
        `Files: ${files.map((output) => output.name).join(", ")}`,
      ].join("\n"),
    }
  } finally {
    await closePdf(opened)
  }
}

/**
 * pdf.js decoding and canvas encoding need the page, so the extraction runs on
 * the main thread. Expected bad input (a non-PDF, a corrupt file) becomes a
 * notice block; an abort still cancels the run.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not extract images from this PDF", async () => {
      try {
        return await extract(input, ctx.progress, ctx.signal)
      } catch (cause) {
        if (ctx.signal.aborted) throw cause
        if (cause instanceof Error && cause.message.trim().length > 0) {
          return { blocks: [B.notice("error", "Could not extract images", cause.message)] }
        }
        throw cause
      }
    }),
})
