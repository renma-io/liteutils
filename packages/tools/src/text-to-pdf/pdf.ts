import type { ParsedDocument } from "./text.ts"

export interface PdfLayoutOptions {
  readonly pageSize: "a4" | "letter"
  readonly fontSize: number
  readonly margin: number
  readonly pageNumbers: boolean
  readonly title: string
}

export interface RenderedPdf {
  readonly bytes: Uint8Array
  readonly pages: number
  readonly replacedCharacters: number
}

const PAGE_SIZES: Readonly<Record<"a4" | "letter", [number, number]>> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
}

const STYLE_SCALE: Readonly<Record<string, number>> = {
  body: 1,
  heading1: 1.65,
  heading2: 1.35,
  heading3: 1.15,
  mono: 0.92,
}

/**
 * pdf-lib's standard fonts use WinAnsi. Map the common typographic characters
 * to ASCII and replace anything else, so a pasted emoji can never make the
 * download fail.
 */
const CHARACTER_MAP: Readonly<Record<string, string>> = {
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": ",",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u2013": "-",
  "\u2014": "-",
  "\u2026": "...",
  "\u2022": "-",
  "\u00a0": " ",
  "\u00ad": "-",
  "\u20ac": "EUR",
  "\u2122": "(TM)",
  "\u00ae": "(R)",
  "\u00a9": "(C)",
  "\u2192": "->",
  "\u2190": "<-",
}

const isKept = (character: string): boolean => {
  const code = character.codePointAt(0) ?? 0
  if (code === 9) return true
  if (code < 32 || code === 127) return false
  return code <= 0xff
}

export const toPdfText = (value: string): { readonly text: string; readonly replaced: number } => {
  let replaced = 0
  let text = ""
  for (const character of value) {
    const mapped = CHARACTER_MAP[character]
    if (mapped !== undefined) {
      text += mapped
      continue
    }
    if (isKept(character)) {
      text += character
    } else {
      text += "?"
      replaced += 1
    }
  }
  return { text, replaced }
}

const formatPageNumber = (page: number, total: number): string => `${page} / ${total}`

export const renderPdf = async (
  document: ParsedDocument,
  options: PdfLayoutOptions,
): Promise<RenderedPdf> => {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  const pdf = await PDFDocument.create({ updateMetadata: false })
  const pageSize = PAGE_SIZES[options.pageSize]
  const margin = Math.min(Math.max(options.margin, 12), Math.min(pageSize[0], pageSize[1]) / 3)
  const bodySize = Math.min(Math.max(options.fontSize, 6), 24)
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const mono = await pdf.embedFont(StandardFonts.Courier)
  const ink = rgb(0.13, 0.11, 0.09)
  const muted = rgb(0.42, 0.39, 0.35)
  const contentWidth = pageSize[0] - margin * 2
  let page = pdf.addPage(pageSize)
  let y = pageSize[1] - margin
  let replacedCharacters = 0

  const ensureSpace = (height: number): void => {
    if (y - height >= margin) return
    page = pdf.addPage(pageSize)
    y = pageSize[1] - margin
  }

  const drawWrapped = (text: string, font: typeof regular, size: number, indent = 0): void => {
    const sanitized = toPdfText(text)
    replacedCharacters += sanitized.replaced
    const available = contentWidth - indent
    const words = sanitized.text.split(/\s+/u).filter((word) => word.length > 0)
    if (words.length === 0) {
      y -= size * 0.55
      return
    }
    let current = ""
    const pieces: Array<string> = []
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`
      if (font.widthOfTextAtSize(candidate, size) <= available) {
        current = candidate
        continue
      }
      if (current.length > 0) pieces.push(current)
      current = word
    }
    if (current.length > 0) pieces.push(current)
    const lineHeight = size * 1.42
    for (const piece of pieces) {
      ensureSpace(lineHeight)
      page.drawText(piece, { x: margin + indent, y: y - size, size, font, color: ink })
      y -= lineHeight
    }
  }

  for (const line of document.lines) {
    if (line.text.trim().length === 0) {
      y -= bodySize * 0.7
      continue
    }
    const scale = STYLE_SCALE[line.style] ?? 1
    const size = bodySize * scale
    if (line.style === "mono") {
      drawWrapped(line.text, mono, size)
    } else if (
      line.style === "heading1" ||
      line.style === "heading2" ||
      line.style === "heading3"
    ) {
      ensureSpace(size * 2)
      y -= size * 0.35
      drawWrapped(line.text, bold, size)
      y -= size * 0.3
    } else {
      drawWrapped(line.text, regular, size)
    }
  }

  const total = pdf.getPageCount()
  if (options.pageNumbers) {
    pdf.getPages().forEach((target, index) => {
      const label = formatPageNumber(index + 1, total)
      const width = regular.widthOfTextAtSize(label, 8)
      target.drawText(label, {
        x: (target.getSize().width - width) / 2,
        y: 16,
        size: 8,
        font: regular,
        color: muted,
      })
    })
  }

  const title = toPdfText(options.title).text.trim()
  if (title.length > 0) pdf.setTitle(title)
  pdf.setCreator("Liteutils")
  pdf.setProducer("Liteutils")
  const bytes = await pdf.save({ useObjectStreams: true, addDefaultPage: false })
  return { bytes: new Uint8Array(bytes), pages: total, replacedCharacters }
}
