import { B, fmt, type Result } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  clamp,
  formatBytes,
  hexColor,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"

const POSITIONS = [
  "bottom-right",
  "bottom-center",
  "bottom-left",
  "top-right",
  "top-center",
  "top-left",
  "center",
] as const
export type SignPosition = (typeof POSITIONS)[number]

const STYLES = ["italic", "print"] as const
type SignStyle = (typeof STYLES)[number]

export interface SignInput {
  readonly signature: string
  readonly page: number
  readonly position: string
  readonly size: number
  readonly style: string
  readonly line: boolean
  readonly includeDate: boolean
  readonly color: string
  readonly outputName: string
}

export const isSignPosition = (value: string): value is SignPosition =>
  POSITIONS.includes(value as SignPosition)

/** The frozen page rule: -1 is the last page, -2 the one before it. */
export const signPageNumber = (requested: number, pageCount: number): number => {
  const pageNumber = requested < 0 ? pageCount + requested + 1 : requested
  if (pageNumber < 1 || pageNumber > pageCount) {
    pdfInputError(`Page ${requested} is outside this ${pageCount}-page PDF.`)
  }
  return pageNumber
}

export const signReceipt = (
  pageNumber: number,
  pageCount: number,
  position: string,
  signature: string,
  name: string,
  size: number,
): string =>
  [
    `Signed page ${pageNumber} of ${pageCount} at ${position.replace("-", " ")} with “${signature}”.`,
    "This is a visual signature, not a cryptographic certificate signature.",
    `Saved ${name} (${formatBytes(size)}).`,
  ].join("\n")

/** The frozen drawing order, margins and fitting loop, as pdf-lib only. */
export const signPdfFile = async (
  file: File,
  values: SignInput,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  const signature = values.signature.replace(/\s+/gu, " ").trim()
  if (signature.length === 0) pdfInputError("Type a signature first.")
  progress?.(10, `Reading ${file.name}`)
  const document = await loadPdf(requirePdfFile(file))
  const { StandardFonts, rgb } = await import("pdf-lib")
  const style: SignStyle = values.style === "print" ? "print" : "italic"
  const font = await document.embedFont(
    style === "print" ? StandardFonts.Helvetica : StandardFonts.TimesRomanItalic,
  )
  const smallFont = await document.embedFont(StandardFonts.Helvetica)
  const color = hexColor(values.color, "#1F3A68")
  const ink = rgb(color.r / 255, color.g / 255, color.b / 255)
  const pageCount = document.getPageCount()
  const pageNumber = signPageNumber(Math.trunc(values.page), pageCount)
  abortIfNeeded(signal ?? new AbortController().signal)
  progress?.(35, `Signing page ${pageNumber}`)
  const page = document.getPage(pageNumber - 1)
  const { width, height } = page.getSize()
  const margin = 48
  const maxWidth = Math.max(1, width - margin * 2)
  let size = clamp(values.size, 8, 72)
  let textWidth = font.widthOfTextAtSize(signature, size)
  if (textWidth > maxWidth) {
    size = Math.max(6, size * (maxWidth / textWidth))
    textWidth = font.widthOfTextAtSize(signature, size)
  }
  const position: SignPosition = isSignPosition(values.position) ? values.position : "bottom-right"
  const lineWidth = Math.min(maxWidth, Math.max(textWidth + 32, 180))
  const lineOffset = 18
  const top = position.startsWith("top")
  const lineY =
    position === "center"
      ? height / 2 - lineOffset
      : top
        ? height - margin - lineOffset
        : margin + lineOffset
  const lineX = position.endsWith("left")
    ? margin
    : position.endsWith("right")
      ? width - margin - lineWidth
      : (width - lineWidth) / 2
  const textX = lineX + (lineWidth - textWidth) / 2
  page.drawText(signature, { x: textX, y: lineY + 8, size, font, color: ink })
  if (values.line) {
    page.drawLine({
      start: { x: lineX, y: lineY },
      end: { x: lineX + lineWidth, y: lineY },
      thickness: 0.8,
      color: ink,
    })
  }
  if (values.includeDate) {
    const date = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
    page.drawText(date, { x: textX, y: lineY - 12, size: 9, font: smallFont, color: ink })
  }
  progress?.(85, "Writing PDF")
  abortIfNeeded(signal ?? new AbortController().signal)
  const name = outputNameFor(values.outputName, "signed.pdf", "pdf")
  const bytes = await savePdf(document)
  progress?.(100, "Done")
  const text = signReceipt(pageNumber, pageCount, position, signature, name, bytes.length)
  return {
    blocks: [
      B.file(name, "application/pdf", pdfFile(name, bytes)),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Page", `${pageNumber} of ${pageCount}`],
        ["Position", position.replace("-", " ")],
        ["Output", `${name} · ${fmt.bytes(bytes.length)}`],
      ]),
    ],
    primaryText: text,
  }
}
