import type { OfficeBlock } from "./ooxml.ts"

export interface OfficeLayoutOptions {
  readonly pageSize: "a4" | "letter"
  readonly margin: number
  readonly fontSize: number
  readonly title: string
}

export interface OfficePdf {
  readonly bytes: Uint8Array
  readonly pages: number
}

const PAGE_SIZES: Readonly<Record<"a4" | "letter", readonly [number, number]>> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
}

/** Map common typographic characters onto the standard PDF font set. */
const pdfSafe = (value: string): string =>
  value
    .replace(/\r?\n/gu, " ")
    .replaceAll("\t", "    ")
    .replaceAll("\u2018", "'")
    .replaceAll("\u2019", "'")
    .replaceAll("\u201c", '"')
    .replaceAll("\u201d", '"')
    .replaceAll("\u2013", "-")
    .replaceAll("\u2014", "-")
    .replaceAll("\u2026", "...")
    .replaceAll("\u2022", "-")
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, "?")

const headingSize = (fontSize: number, level: number): number => {
  switch (level) {
    case 1:
      return Math.round(fontSize * 1.75 * 10) / 10
    case 2:
      return Math.round(fontSize * 1.45 * 10) / 10
    case 3:
      return Math.round(fontSize * 1.2 * 10) / 10
    default:
      return fontSize
  }
}

/**
 * Lay the extracted blocks out with pdf-lib and the standard fonts. Images,
 * columns, colours, headers and footers are not part of the text model, so
 * this is deliberately a clean reading layout rather than a visual replica.
 */
export const renderOfficePdf = async (
  blocks: ReadonlyArray<OfficeBlock>,
  options: OfficeLayoutOptions,
): Promise<OfficePdf> => {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  type PdfPage = import("pdf-lib").PDFPage
  type PdfFont = import("pdf-lib").PDFFont

  const [pageWidth, pageHeight] = PAGE_SIZES[options.pageSize]
  const margin = Math.max(18, Math.min(120, options.margin))
  const bodySize = Math.max(6, Math.min(24, options.fontSize))
  const lineHeight = bodySize * 1.45
  const contentWidth = pageWidth - margin * 2
  const document = await PDFDocument.create({ updateMetadata: false })
  document.setTitle(pdfSafe(options.title).slice(0, 120))
  document.setProducer("Liteutils local Office text layout")
  const regular = await document.embedFont(StandardFonts.Helvetica)
  const bold = await document.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.129, 0.114, 0.09)
  const soft = rgb(0.42, 0.39, 0.35)

  let page: PdfPage = document.addPage([pageWidth, pageHeight])
  let y = pageHeight - margin
  const pages: Array<PdfPage> = [page]

  const addPage = (): void => {
    page = document.addPage([pageWidth, pageHeight])
    pages.push(page)
    y = pageHeight - margin
  }

  const wrap = (text: string, font: PdfFont, size: number, width: number): Array<string> => {
    const words = pdfSafe(text)
      .split(/\s+/u)
      .filter((word) => word.length > 0)
    const lines: Array<string> = []
    let current = ""
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`
      if (font.widthOfTextAtSize(candidate, size) <= width) {
        current = candidate
        continue
      }
      if (current.length > 0) {
        lines.push(current)
        current = ""
      }
      let rest = word
      while (rest.length > 0 && font.widthOfTextAtSize(rest, size) > width) {
        let cut = rest.length
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut -= 1
        lines.push(rest.slice(0, cut))
        rest = rest.slice(cut)
      }
      current = rest
    }
    if (current.length > 0) lines.push(current)
    return lines.length === 0 ? [""] : lines
  }

  const draw = (text: string, x: number, top: number, size: number, font: PdfFont): void => {
    page.drawText(pdfSafe(text), { x, y: top, size, font, color: ink })
  }

  for (const block of blocks) {
    if (block.kind === "page-break") {
      addPage()
      continue
    }
    const size = block.kind === "heading" ? headingSize(bodySize, block.level) : bodySize
    const font = block.kind === "heading" ? bold : regular
    const indent = block.kind === "list" ? 14 + Math.min(4, block.level) * 14 : 0
    const prefix = block.kind === "list" ? `${block.level === 0 ? "-" : "o"} ` : ""
    const available = Math.max(40, contentWidth - indent)
    const lines = wrap(`${prefix}${block.text}`, font, size, available)
    const gapBefore = block.kind === "heading" ? (block.level <= 2 ? 14 : 9) : 4
    const gapAfter = block.kind === "heading" ? 5 : 3
    if (y - gapBefore - size - lineHeight < margin + 10) addPage()
    y -= gapBefore
    for (const line of lines) {
      if (y - size < margin + 10) addPage()
      draw(line, margin + indent, y - size, size, font)
      y -= lineHeight
    }
    y -= gapAfter
  }

  const footerSize = 7.5
  pages.forEach((pdfPage, index) => {
    pdfPage.drawLine({
      start: { x: margin, y: 34 },
      end: { x: pageWidth - margin, y: 34 },
      thickness: 0.5,
      color: rgb(0.78, 0.75, 0.68),
    })
    pdfPage.drawText(pdfSafe(options.title).slice(0, 70), {
      x: margin,
      y: 24,
      size: footerSize,
      font: regular,
      color: soft,
    })
    const label = `Page ${index + 1} of ${pages.length}`
    pdfPage.drawText(label, {
      x: pageWidth - margin - regular.widthOfTextAtSize(label, footerSize),
      y: 24,
      size: footerSize,
      font: regular,
      color: soft,
    })
  })

  return { bytes: await document.save(), pages: pages.length }
}
