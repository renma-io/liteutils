import { B, type Result } from "@liteutils/toolkit"
import type { PDFDocument } from "pdf-lib"

/**
 * Copies of the frozen PDF primitives in
 * `packages/tools-catalog/src/impl/pdf.ts`.
 *
 * The legacy implementation stays untouched for the remaining PDF pages, so a
 * port imports this module instead. Everything here is pure JavaScript plus
 * pdf-lib: no canvas, DOM or Node built-ins. That keeps the worker jobs safe
 * and lets the Node test suite load the same code.
 */

export const PDF_MIME = "application/pdf"

export class PdfInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "PdfInputError"
  }
}

export const pdfInputError = (message: string): never => {
  throw new PdfInputError(message)
}

export const abortIfNeeded = (signal: AbortSignal): void => {
  if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
}

/**
 * Expected bad input becomes a notice block (Definition of Done §5), while an
 * abort still cancels the job and an unexpected error still fails it.
 */
export const catchPdfInput = async (
  signal: AbortSignal,
  title: string,
  work: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await work()
  } catch (cause) {
    if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
    if (cause instanceof PdfInputError) {
      return { blocks: [B.notice("error", title, cause.message)] }
    }
    throw cause
  }
}

export const baseName = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

export const withSuffix = (name: string, suffix: string, extension: string): string =>
  `${baseName(name)}${suffix}.${extension}`

export const ensureExtension = (name: string, extension: string): string => {
  const cleaned = name.trim().replace(/[/\\]+/g, "-")
  const candidate = cleaned.length > 0 ? cleaned : `output.${extension}`
  return candidate.toLowerCase().endsWith(`.${extension}`) ? candidate : `${candidate}.${extension}`
}

/** The frozen output-name option: blank uses the caller's fallback. */
export const outputNameFor = (requested: string, fallback: string, extension = "pdf"): string =>
  ensureExtension(requested.trim().length > 0 ? requested : fallback, extension)

export const pdfFile = (name: string, bytes: Uint8Array): File =>
  new File([Uint8Array.from(bytes)], name, { type: PDF_MIME })

export const isPdfFile = (file: File): boolean =>
  file.type === PDF_MIME || file.name.toLowerCase().endsWith(".pdf")

export const requirePdfFile = (file: File): File => {
  if (!isPdfFile(file)) {
    pdfInputError(`${file.name} is not a PDF. Stage a PDF file and try again.`)
  }
  return file
}

export const loadPdf = async (file: File): Promise<PDFDocument> => {
  const { PDFDocument } = await import("pdf-lib")
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.byteLength === 0) pdfInputError(`${file.name} is empty.`)
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ""
    if (message.toLowerCase().includes("encrypted")) {
      return pdfInputError(
        `${file.name} is password-protected. Save an unlocked copy and try again.`,
      )
    }
    return pdfInputError(
      `${file.name} could not be opened as a PDF. Try another file or repair this one first.`,
    )
  }
}

export const savePdf = async (document: PDFDocument): Promise<Uint8Array> => {
  try {
    return await document.save({ useObjectStreams: true, addDefaultPage: false })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "The PDF could not be written."
    throw new Error(`Could not write the PDF. ${message}`)
  }
}

export const clearDocumentInfo = (document: PDFDocument): void => {
  document.setTitle("")
  document.setAuthor("")
  document.setSubject("")
  document.setKeywords([])
  document.setCreator("")
  document.setProducer("")
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${round(bytes / 1024, 1)} KB`
  return `${round(bytes / (1024 * 1024), 2)} MB`
}

interface RgbValue {
  readonly r: number
  readonly g: number
  readonly b: number
}

const parseHex = (value: string): RgbValue | undefined => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return undefined
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

export const hexColor = (value: string, fallback: string): RgbValue =>
  parseHex(value) ?? parseHex(fallback) ?? { r: 0, g: 0, b: 0 }

const rangeTokens = (spec: string): string[] => {
  const normalized = spec.replace(/\band\b/giu, ",")
  return normalized
    .split(/[,;\n]+/u)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
}

const validatePage = (page: number, pageCount: number): void => {
  if (!Number.isInteger(page) || page < 1 || page > pageCount) {
    pdfInputError(`Page ${page} is outside this ${pageCount}-page PDF.`)
  }
}

const resolveRangeToken = (token: string, pageCount: number): number[] => {
  const value = token.toLowerCase()
  if (value === "all") return Array.from({ length: pageCount }, (_, index) => index)
  if (value === "odd") {
    return Array.from({ length: pageCount }, (_, index) => index).filter(
      (index) => (index + 1) % 2 === 1,
    )
  }
  if (value === "even") {
    return Array.from({ length: pageCount }, (_, index) => index).filter(
      (index) => (index + 1) % 2 === 0,
    )
  }
  const single = /^(\d+)$/u.exec(value)
  if (single !== null) {
    const page = Number.parseInt(single[1] ?? "0", 10)
    validatePage(page, pageCount)
    return [page - 1]
  }
  const range = /^(\d+)\s*-\s*(\d+)$/u.exec(value)
  if (range !== null) {
    const start = Number.parseInt(range[1] ?? "0", 10)
    const end = Number.parseInt(range[2] ?? "0", 10)
    if (start > end) pdfInputError(`Page range “${token}” runs backwards. Write ${end}-${start}.`)
    validatePage(start, pageCount)
    validatePage(end, pageCount)
    return Array.from({ length: end - start + 1 }, (_, offset) => start - 1 + offset)
  }
  return pdfInputError(`“${token}” is not a page or range. Use 1, 3-5, odd, even, or all.`)
}

export const parseRangeGroups = (spec: string, pageCount: number): number[][] => {
  const tokens = rangeTokens(spec)
  if (tokens.length === 0) pdfInputError("Add at least one page or range.")
  return tokens.map((token) => resolveRangeToken(token, pageCount))
}

/** Parsed page indexes (zero-based), de-duplicated in input order. */
export const parsePageList = (
  spec: string,
  pageCount: number,
  allWhenBlank: boolean,
): number[] => {
  const trimmed = spec.trim()
  if (trimmed.length === 0) {
    if (allWhenBlank) return Array.from({ length: pageCount }, (_, index) => index)
    pdfInputError("Add at least one page or range.")
  }
  const pages: number[] = []
  for (const group of parseRangeGroups(trimmed, pageCount)) {
    for (const page of group) {
      if (!pages.includes(page)) pages.push(page)
    }
  }
  return pages
}

export const pageSlug = (pages: ReadonlyArray<number>): string => {
  if (pages.length === 0) return "pages-none"
  const first = pages[0] ?? 0
  if (pages.length === 1) return `page-${first + 1}`
  const last = pages[pages.length - 1] ?? first
  const contiguous = pages.every((page, index) => page === first + index)
  return contiguous
    ? `pages-${first + 1}-${last + 1}`
    : `pages-${pages.map((page) => page + 1).join("-")}`
}

export const pageLabel = (pages: ReadonlyArray<number>): string => {
  if (pages.length === 0) return "no pages"
  const first = pages[0] ?? 0
  if (pages.length === 1) return `page ${first + 1}`
  const last = pages[pages.length - 1] ?? first
  const contiguous = pages.every((page, index) => page === first + index)
  return contiguous
    ? `pages ${first + 1}-${last + 1}`
    : `pages ${pages.map((page) => page + 1).join(", ")}`
}

export const uniqueName = (candidate: string, used: Set<string>, extension: string): string => {
  if (!used.has(candidate)) {
    used.add(candidate)
    return candidate
  }
  let counter = 2
  while (true) {
    const next = withSuffix(candidate, `-${counter}`, extension)
    if (!used.has(next)) {
      used.add(next)
      return next
    }
    counter += 1
  }
}

export interface InspectFact {
  readonly label: string
  readonly value: string
}

/** Main-thread page count for a staged PDF; unreadable files stay stageable. */
export const inspectPdfPages = async (file: File): Promise<ReadonlyArray<InspectFact>> => {
  try {
    const document = await loadPdf(requirePdfFile(file))
    return [{ label: "Pages", value: String(document.getPageCount()) }]
  } catch {
    return [{ label: "Pages", value: "unreadable" }]
  }
}
