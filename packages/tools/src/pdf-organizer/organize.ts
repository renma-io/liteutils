import type { PDFDocument as PdfLibDocument } from "pdf-lib"
import { B, type Result } from "@liteutils/toolkit"
import {
  PDF_MIME,
  abortIfNeeded,
  formatBytes,
  loadPdf,
  outputNameFor,
  parseRangeGroups,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"

export const DEFAULT_OUTPUT_NAME = "organized.pdf"

/** The frozen page-order syntax: numbers, ranges, odd, even and all. */
export const parsePageOrder = (spec: string, pageCount: number): number[] => {
  const trimmed = spec.trim()
  if (trimmed.length === 0) pdfInputError("Enter the pages to keep, in order.")
  const pages: number[] = []
  for (const group of parseRangeGroups(trimmed, pageCount)) {
    pages.push(...group)
  }
  return pages
}

const validateOrder = (order: ReadonlyArray<number>, pageCount: number): void => {
  if (order.length === 0) pdfInputError("Keep at least one page.")
  for (const page of order) {
    if (!Number.isInteger(page) || page < 0 || page >= pageCount) {
      pdfInputError(`Page ${page + 1} is outside this ${pageCount}-page PDF.`)
    }
  }
}

/**
 * Copy the pages in `order` into a new PDF. The receipt wording is copied
 * verbatim from the frozen page. Pure pdf-lib, so the worker batch and the
 * main-thread editor export run the same code.
 */
export const organizeLoadedPdf = async (
  source: PdfLibDocument,
  order: ReadonlyArray<number>,
  outputName: string,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  const pageCount = source.getPageCount()
  validateOrder(order, pageCount)
  if (signal !== undefined) abortIfNeeded(signal)
  progress?.(10, "Copying pages")
  const { PDFDocument } = await import("pdf-lib")
  const output = await PDFDocument.create()
  const copied = await output.copyPages(source, [...order])
  for (const page of copied) output.addPage(page)
  if (signal !== undefined) abortIfNeeded(signal)
  const name = outputNameFor(outputName, DEFAULT_OUTPUT_NAME, "pdf")
  progress?.(90, "Writing PDF")
  const bytes = await savePdf(output)
  progress?.(100, "Done")
  const kept = new Set(order)
  const removed = source.getPageIndices().filter((index) => !kept.has(index))
  const text = [
    `Reordered ${pageCount} pages into ${order.length} pages: ${order.map((page) => page + 1).join(", ")}.`,
    removed.length > 0
      ? `Removed pages: ${removed.map((page) => page + 1).join(", ")}.`
      : "No pages were removed.",
    ...(order.length !== kept.size ? ["Some pages appear more than once."] : []),
    `Saved ${name} (${formatBytes(bytes.length)}).`,
  ].join("\n")
  return {
    blocks: [B.file(name, PDF_MIME, pdfFile(name, bytes))],
    primaryText: text,
  }
}

/** Open one staged file, then copy its pages in the requested order. */
export const organizePdfFile = async (
  file: File,
  order: ReadonlyArray<number>,
  outputName: string,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  const source = await loadPdf(requirePdfFile(file))
  return organizeLoadedPdf(source, order, outputName, progress, signal)
}
