import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  clamp,
  formatBytes,
  hexColor,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"

type PageNumberValues = ValuesOf<typeof meta.fields>

const numberPages = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: PageNumberValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0] ?? pdfInputError("Stage a PDF to number.")
  const format = input.values.format.trim()
  if (!format.includes("{page}") && !format.includes("{pages}")) {
    pdfInputError("Use {page} or {pages} in the format.")
  }
  progress(10, `Reading ${file.name}`)
  const document = await loadPdf(requirePdfFile(file))
  const { StandardFonts, rgb } = await import("pdf-lib")
  const font = await document.embedFont(StandardFonts.Helvetica)
  const color = hexColor(input.values.color, "#211D17")
  const ink = rgb(color.r / 255, color.g / 255, color.b / 255)
  const pageCount = document.getPageCount()
  const startPage = Math.trunc(input.values.startPage)
  if (startPage < 1 || startPage > pageCount) {
    pdfInputError(`Start page ${startPage} is outside this ${pageCount}-page PDF.`)
  }
  const startNumber = Math.max(0, Math.trunc(input.values.startNumber))
  const position = input.values.position
  const margin = clamp(input.values.margin, 0, 120)
  const requestedSize = clamp(input.values.fontSize, 6, 36)
  let firstLabel = ""
  for (let index = startPage - 1; index < pageCount; index += 1) {
    abortIfNeeded(signal)
    progress(
      20 + Math.round(((index - (startPage - 1)) / Math.max(1, pageCount - startPage + 1)) * 70),
      `Numbering page ${index + 1}`,
    )
    const page = document.getPage(index)
    const { width, height } = page.getSize()
    const label = format
      .replaceAll("{page}", String(startNumber + index - (startPage - 1)))
      .replaceAll("{pages}", String(pageCount))
    if (firstLabel.length === 0) firstLabel = label
    let size = requestedSize
    let textWidth = font.widthOfTextAtSize(label, size)
    const available = Math.max(1, width - margin * 2)
    if (textWidth > available) {
      size = Math.max(6, size * (available / textWidth))
      textWidth = font.widthOfTextAtSize(label, size)
    }
    const x = position.endsWith("left")
      ? margin
      : position.endsWith("right")
        ? width - margin - textWidth
        : (width - textWidth) / 2
    const y = position.startsWith("top") ? height - margin - size : margin
    page.drawText(label, { x, y, size, font, color: ink })
  }
  progress(95, "Writing PDF")
  abortIfNeeded(signal)
  const stamped = pageCount - startPage + 1
  const name = outputNameFor(input.values.outputName, "numbered.pdf", "pdf")
  const bytes = await savePdf(document)
  progress(100, "Done")
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Numbered ${stamped} of ${pageCount} pages from page ${startPage}${startNumber === 1 ? "" : ` starting at ${startNumber}`}.`,
      `First label: “${firstLabel}” at ${position.replace("-", " ")}.`,
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
  }
}

/**
 * Standard-font stamping is pure pdf-lib, so the pooled worker can run it.
 * The fitting loop, edge margins and result wording are the frozen ones.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not number this PDF", async () =>
      numberPages(input, ctx.progress, ctx.signal),
    ),
})
