import { B, fmt, type Result } from "@liteutils/toolkit"
import {
  PDF_MIME,
  abortIfNeeded,
  clamp,
  loadPdf,
  outputNameFor,
  parsePageList,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
  withSuffix,
} from "../_shared/pdf.ts"
import {
  canvasBytes,
  closePdf,
  findPdfTextBoxes,
  openPdf,
  pageTextItems,
  pdfCanvasBoxOf,
  renderPdfPage,
} from "../_shared/pdfRender.ts"

export interface RedactInput {
  readonly search: string
  readonly matchCase: boolean
  readonly wholeWord: boolean
  readonly pages: string
  readonly dpi: number
  readonly padding: number
  readonly outputName: string
}

export interface RedactAnalysis {
  readonly pageCount: number
  readonly matchCount: number
  readonly matchedPages: ReadonlyArray<number>
  readonly textPages: number
  readonly previewPage: number
  readonly previewUrl: string | null
}

export const redactReceipt = (
  file: File,
  search: string,
  matchCount: number,
  matchedPages: ReadonlyArray<number>,
  pageCount: number,
  name: string,
  size: string,
): string => {
  const unaffected = pageCount - matchedPages.length
  return [
    `Redacted ${matchCount} match${matchCount === 1 ? "" : "es"} for “${search}” on page${matchedPages.length === 1 ? "" : "s"} ${matchedPages.join(", ")} of ${file.name}.`,
    `Flattened ${matchedPages.length} page${matchedPages.length === 1 ? "" : "s"} so the hidden text is gone; ${unaffected} page${unaffected === 1 ? "" : "s"} kept their selectable text.`,
    `Saved ${name} (${size}).`,
  ].join("\n")
}

const paintBoxes = (
  canvas: HTMLCanvasElement,
  viewport: Parameters<typeof pdfCanvasBoxOf>[1],
  boxes: ReadonlyArray<{
    readonly x: number
    readonly y: number
    readonly width: number
    readonly height: number
  }>,
  paddingPixels: number,
): void => {
  const context = canvas.getContext("2d")
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")
  context.fillStyle = "#000000"
  for (const box of boxes) {
    if (box.width <= 0 || box.height <= 0) continue
    const canvasBox = pdfCanvasBoxOf(box, viewport, paddingPixels)
    context.fillRect(canvasBox.x, canvasBox.y, canvasBox.width, canvasBox.height)
  }
}

/**
 * Search the selected pages and render the first matched page with the black
 * boxes burned in. The export repeats this search on every selected page and
 * flattens each matched page.
 */
export const analyzeRedaction = async (
  file: File,
  values: Pick<RedactInput, "search" | "matchCase" | "wholeWord" | "pages" | "padding"> & {
    readonly maxPreviewPages?: number
  },
): Promise<RedactAnalysis> => {
  const search = values.search.trim()
  if (search.length === 0) pdfInputError("Type the text to redact.")
  const opened = await openPdf(file)
  try {
    const pageCount = opened.document.numPages
    const selected = new Set(parsePageList(values.pages, pageCount, true))
    const matchedPages: number[] = []
    let matchCount = 0
    let textPages = 0
    let previewUrl: string | null = null
    let previewPage = 0
    for (let index = 0; index < pageCount; index += 1) {
      if (!selected.has(index)) continue
      const page = await opened.document.getPage(index + 1)
      let items
      try {
        items = await pageTextItems(page)
      } finally {
        page.cleanup()
      }
      if (items.length > 0) textPages += 1
      const matches = findPdfTextBoxes(items, search, values.matchCase, values.wholeWord)
      if (matches.matchCount === 0) continue
      matchedPages.push(index + 1)
      matchCount += matches.matchCount
      if (previewUrl === null && matchedPages.length <= Math.max(0, values.maxPreviewPages ?? 1)) {
        const rendered = await renderPdfPage(opened.document, index + 1, 72)
        paintBoxes(rendered.canvas, rendered.viewport, matches.boxes, clamp(values.padding, 0, 24))
        previewUrl = rendered.canvas.toDataURL("image/png")
        previewPage = index + 1
      }
    }
    return { pageCount, matchCount, matchedPages, textPages, previewPage, previewUrl }
  } finally {
    await closePdf(opened)
  }
}

/**
 * Burn the matching boxes into each selected page, flatten those pages, and
 * copy the rest untouched. pdf.js rendering keeps this on the main thread.
 */
export const redactPdfFile = async (
  file: File,
  values: RedactInput,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  const search = values.search.trim()
  if (search.length === 0) pdfInputError("Type the text to redact.")
  const dpi = clamp(values.dpi, 72, 400)
  const padding = clamp(values.padding, 0, 24)
  progress?.(5, `Reading ${file.name}`)
  const source = await loadPdf(requirePdfFile(file))
  const opened = await openPdf(file)
  try {
    const pageCount = source.getPageCount()
    const selected = new Set(parsePageList(values.pages, pageCount, true))
    const { PDFDocument } = await import("pdf-lib")
    const output = await PDFDocument.create()
    const matchedPages: number[] = []
    let matchCount = 0
    let textPages = 0
    for (let index = 0; index < pageCount; index += 1) {
      if (signal !== undefined) abortIfNeeded(signal)
      if (!selected.has(index)) {
        const copied = await output.copyPages(source, [index])
        const page = copied[0]
        if (page !== undefined) output.addPage(page)
        continue
      }
      progress?.(
        10 + Math.round((index / Math.max(1, pageCount)) * 75),
        `Scanning page ${index + 1}`,
      )
      const page = await opened.document.getPage(index + 1)
      let items
      try {
        items = await pageTextItems(page)
      } finally {
        page.cleanup()
      }
      if (items.length > 0) textPages += 1
      const matches = findPdfTextBoxes(items, search, values.matchCase, values.wholeWord)
      if (matches.matchCount === 0) {
        const copied = await output.copyPages(source, [index])
        const copiedPage = copied[0]
        if (copiedPage !== undefined) output.addPage(copiedPage)
        continue
      }
      const rendered = await renderPdfPage(opened.document, index + 1, dpi)
      paintBoxes(rendered.canvas, rendered.viewport, matches.boxes, (padding * dpi) / 72)
      const png = await canvasBytes(rendered.canvas, "image/png")
      const image = await output.embedPng(png)
      const width = (rendered.width * 72) / dpi
      const height = (rendered.height * 72) / dpi
      const outPage = output.addPage([width, height])
      outPage.drawImage(image, { x: 0, y: 0, width, height })
      matchedPages.push(index + 1)
      matchCount += matches.matchCount
    }
    if (matchedPages.length === 0) {
      if (textPages === 0) {
        pdfInputError(
          "This PDF has no text layer to search. Redaction needs selectable text; image-only scans need OCR first.",
        )
      }
      pdfInputError(
        `No matches for “${search}” on the selected pages. Check the spelling or turn off whole-word matching.`,
      )
    }
    progress?.(92, "Writing PDF")
    if (signal !== undefined) abortIfNeeded(signal)
    const name = outputNameFor(values.outputName, withSuffix(file.name, "-redacted", "pdf"), "pdf")
    const bytes = await savePdf(output)
    progress?.(100, "Done")
    const text = redactReceipt(
      file,
      search,
      matchCount,
      matchedPages,
      pageCount,
      name,
      fmt.bytes(bytes.length),
    )
    return {
      blocks: [
        B.file(name, PDF_MIME, pdfFile(name, bytes)),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          [
            "Matches",
            `${matchCount} on ${matchedPages.length} page${matchedPages.length === 1 ? "" : "s"}`,
          ],
          ["Flattened pages", matchedPages.join(", ")],
          ["Output", `${name} · ${fmt.bytes(bytes.length)}`],
        ]),
      ],
      primaryText: text,
    }
  } finally {
    await closePdf(opened)
  }
}
