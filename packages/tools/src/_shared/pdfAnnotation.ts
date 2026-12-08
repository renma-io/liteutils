import type { PDFFont, PDFPage, RGB } from "pdf-lib"

export const NOTE_POSITIONS = [
  ["top-left", "Top left"],
  ["top-center", "Top centre"],
  ["top-right", "Top right"],
  ["middle-left", "Middle left"],
  ["center", "Centre"],
  ["middle-right", "Middle right"],
  ["bottom-left", "Bottom left"],
  ["bottom-center", "Bottom centre"],
  ["bottom-right", "Bottom right"],
] as const

export type NotePosition = (typeof NOTE_POSITIONS)[number][0]

export interface NoteStyle {
  readonly text: string
  readonly fontSize: number
  readonly color: RGB
  readonly background: boolean
}

export interface NoteBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const PADDING = 8
const LINE_FACTOR = 1.35

export const wrappedNoteLines = (
  font: PDFFont,
  text: string,
  fontSize: number,
  maxWidth: number,
): ReadonlyArray<string> => {
  const source = text.replace(/\r\n?/gu, "\n").split("\n")
  const lines: Array<string> = []
  for (const paragraph of source) {
    const words = paragraph.split(/\s+/u).filter((word) => word.length > 0)
    if (words.length === 0) {
      lines.push("")
      continue
    }
    let current = ""
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`
      if (current.length > 0 && font.widthOfTextAtSize(candidate, fontSize) > maxWidth) {
        lines.push(current)
        current = word
      } else {
        current = candidate
      }
    }
    if (current.length > 0) lines.push(current)
  }
  return lines.length === 0 ? [""] : lines
}

const positionOf = (
  position: NotePosition,
  pageWidth: number,
  pageHeight: number,
  boxWidth: number,
  boxHeight: number,
  margin: number,
): { readonly x: number; readonly y: number } => {
  const horizontal =
    position === "top-left" || position === "middle-left" || position === "bottom-left"
      ? margin
      : position === "top-center" || position === "center" || position === "bottom-center"
        ? (pageWidth - boxWidth) / 2
        : pageWidth - margin - boxWidth
  const vertical =
    position === "top-left" || position === "top-center" || position === "top-right"
      ? pageHeight - margin
      : position === "middle-left" || position === "center" || position === "middle-right"
        ? (pageHeight + boxHeight) / 2
        : margin + boxHeight
  return { x: horizontal, y: vertical }
}

/**
 * Draw a wrapped text note with its top-left corner at `x`,`y` (PDF points,
 * y up). The helper returns the box it occupied, so the editor can show the
 * same geometry on its canvas preview.
 */
export const drawPdfNote = (
  page: PDFPage,
  font: PDFFont,
  note: NoteStyle & {
    readonly x: number
    readonly y: number
    readonly maxWidth: number
    readonly margin?: number
  },
): NoteBox => {
  const fontSize = Math.max(4, note.fontSize)
  const maxWidth = Math.max(40, note.maxWidth - PADDING * 2)
  const lines = wrappedNoteLines(font, note.text, fontSize, maxWidth)
  const textWidth = lines.reduce(
    (widest, line) => Math.max(widest, font.widthOfTextAtSize(line, fontSize)),
    0,
  )
  const width = Math.max(60, Math.min(note.maxWidth, textWidth + PADDING * 2))
  const height = lines.length * fontSize * LINE_FACTOR + PADDING * 2
  const x = Math.min(Math.max(0, note.x), Math.max(0, page.getWidth() - width))
  const y = Math.min(Math.max(height, note.y), page.getHeight())
  if (note.background) {
    page.drawRectangle({
      x,
      y: y - height,
      width,
      height,
      color: note.color,
      opacity: 0.12,
      borderColor: note.color,
      borderWidth: 0.6,
      borderOpacity: 0.5,
    })
  }
  lines.forEach((line, index) => {
    page.drawText(line, {
      x: x + PADDING,
      y: y - PADDING - fontSize - index * fontSize * LINE_FACTOR,
      size: fontSize,
      font,
      color: note.color,
    })
  })
  return { x, y: y - height, width, height }
}

/** Place a note in one of the nine positions, wrapping to the page margin. */
export const drawPdfNoteAtPosition = (
  page: PDFPage,
  font: PDFFont,
  note: NoteStyle & {
    readonly position: NotePosition
    readonly margin: number
  },
): NoteBox => {
  const maxWidth = Math.max(80, page.getWidth() - note.margin * 2)
  const probe = wrappedNoteLines(
    font,
    note.text,
    Math.max(4, note.fontSize),
    Math.max(40, maxWidth - PADDING * 2),
  )
  const textWidth = probe.reduce(
    (widest, line) => Math.max(widest, font.widthOfTextAtSize(line, Math.max(4, note.fontSize))),
    0,
  )
  const boxWidth = Math.max(60, Math.min(maxWidth, textWidth + PADDING * 2))
  const boxHeight = probe.length * Math.max(4, note.fontSize) * LINE_FACTOR + PADDING * 2
  const point = positionOf(
    note.position,
    page.getWidth(),
    page.getHeight(),
    boxWidth,
    boxHeight,
    note.margin,
  )
  return drawPdfNote(page, font, {
    ...note,
    x: point.x,
    y: point.y,
    maxWidth,
  })
}
