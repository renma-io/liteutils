import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import type { Color, PDFFont, PDFPage } from "pdf-lib"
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
import { meta } from "./meta.ts"
import { batesLabel, formatStampDate, localIsoDate, parseStampDate, templateText } from "./stamp.ts"

type StampValues = ValuesOf<typeof meta.fields>

interface DrawOptions {
  readonly font: PDFFont
  readonly size: number
  readonly margin: number
  readonly color: ReturnType<typeof hexColor>
}

const fitSize = (
  text: string,
  page: PDFPage,
  options: DrawOptions,
): { readonly size: number; readonly width: number } => {
  const available = Math.max(1, page.getSize().width - options.margin * 2)
  let size = clamp(options.size, 6, 36)
  let width = options.font.widthOfTextAtSize(text, size)
  if (width > available) {
    size = Math.max(4, size * (available / width))
    width = options.font.widthOfTextAtSize(text, size)
  }
  return { size, width }
}

const drawAt = (
  page: PDFPage,
  text: string,
  position: string,
  options: DrawOptions,
  rgb: (red: number, green: number, blue: number) => Color,
): void => {
  const { size, width } = fitSize(text, page, options)
  const { width: pageWidth, height } = page.getSize()
  const x = position.endsWith("left")
    ? options.margin
    : position.endsWith("right")
      ? pageWidth - options.margin - width
      : (pageWidth - width) / 2
  const y = position.startsWith("top") ? height - options.margin - size : options.margin
  page.drawText(text, {
    x,
    y,
    size,
    font: options.font,
    color: rgb(options.color.r / 255, options.color.g / 255, options.color.b / 255),
  })
}

const stamp = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: StampValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const source = input.files[0] ?? pdfInputError("Stage a PDF to stamp.")
  const file = requirePdfFile(source)
  const values = input.values
  const mode = values.mode
  if (
    mode === "header-footer" &&
    values.header.trim().length === 0 &&
    values.footer.trim().length === 0
  ) {
    pdfInputError("Add a header or footer line, or both.")
  }
  const now = new Date()
  const date = parseStampDate(values.date, now)
  if (mode === "date" && date === undefined) {
    pdfInputError("Enter the date as YYYY-MM-DD, or leave it as today.")
  }
  const today = localIsoDate(now)
  progress(10, `Reading ${file.name}`)
  const document = await loadPdf(file)
  const { StandardFonts, rgb } = await import("pdf-lib")
  const font = await document.embedFont(StandardFonts.Helvetica)
  const options: DrawOptions = {
    font,
    size: values.fontSize,
    margin: clamp(values.margin, 0, 120),
    color: hexColor(values.color, "#211D17"),
  }
  const pages = document.getPages()
  const total = pages.length
  const title = document.getTitle() ?? file.name.replace(/\.[^.]+$/u, "")
  let firstLabel = ""
  let lastLabel = ""
  for (const [index, page] of pages.entries()) {
    abortIfNeeded(signal)
    progress(20 + Math.round((index / Math.max(1, total)) * 70), `Stamping page ${index + 1}`)
    let label = ""
    if (mode === "header-footer") {
      const valuesForPage = { page: index + 1, pages: total, date: today, title }
      const header = templateText(values.header, valuesForPage).trim()
      const footer = templateText(values.footer, valuesForPage).trim()
      if (header.length > 0) drawAt(page, header, "top-center", options, rgb)
      if (footer.length > 0) drawAt(page, footer, "bottom-center", options, rgb)
      label = header.length > 0 ? header : footer
    } else if (mode === "bates") {
      label = batesLabel(values.prefix, values.start, values.digits, index)
      drawAt(page, label, values.position, options, rgb)
    } else {
      label = formatStampDate(date ?? now, values.dateFormat)
      drawAt(page, label, values.position, options, rgb)
    }
    if (firstLabel.length === 0) firstLabel = label
    lastLabel = label
  }
  abortIfNeeded(signal)
  progress(95, "Writing PDF")
  const name = outputNameFor(values.outputName, "stamped.pdf", "pdf")
  const bytes = await savePdf(document)
  progress(100, "Done")
  const position =
    mode === "header-footer" ? "header and footer" : values.position.replace("-", " ")
  return {
    blocks: [
      B.file(name, "application/pdf", pdfFile(name, bytes)),
      B.stats([
        ["Pages stamped", String(total)],
        ["First stamp", firstLabel || "none"],
        ["Last stamp", lastLabel || "none"],
        ["Placement", position],
        ["Output size", formatBytes(bytes.length)],
      ]),
    ],
    primaryText: `Stamped ${total} pages from ${file.name}${firstLabel.length === 0 ? "" : ` with “${firstLabel}”${lastLabel === firstLabel ? "" : ` … “${lastLabel}”`}`} at ${position}. Saved ${name} (${formatBytes(bytes.length)}).`,
  }
}

/**
 * Standard-font stamping is pure pdf-lib, so the pooled worker can run it.
 * One implementation serves the date, Bates and header/footer presets.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not stamp this PDF", async () =>
      stamp(input, ctx.progress, ctx.signal),
    ),
})
