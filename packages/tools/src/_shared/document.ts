/**
 * Invoice, quote and receipt helpers shared by the document tools.
 *
 * The line parser, totals formula and PDF layout are copies of the frozen
 * `impl/ledger.ts` behaviour. HTML is generated locally for the live preview
 * and PDF rendering imports `pdf-lib` only inside the async `render` call, so
 * the library stays in its own lazily loaded chunk.
 */

export interface LineItem {
  readonly description: string
  readonly quantity: number
  readonly unitPrice: number
  readonly amount: number
}

export interface DocumentTotals {
  readonly subtotal: number
  readonly discount: number
  readonly tax: number
  readonly total: number
}

export type LineItemsResult =
  | { readonly ok: true; readonly items: ReadonlyArray<LineItem> }
  | { readonly ok: false; readonly message: string }

export interface DocumentMeta {
  readonly label: string
  readonly value: string
}

export interface DocumentTotal extends DocumentMeta {
  readonly strong?: boolean
}

export interface DocumentSpec {
  readonly title: string
  readonly reference: string
  readonly meta: ReadonlyArray<DocumentMeta>
  readonly partyLabel: string
  readonly partyName: string
  readonly items?: ReadonlyArray<LineItem>
  readonly details?: ReadonlyArray<DocumentMeta>
  readonly totals: ReadonlyArray<DocumentTotal>
  readonly note?: string
  readonly footer: string
  /** Hide the unit price and amount columns, as on a packing slip. Default true. */
  readonly showPrices?: boolean
  /** Item table column labels; defaults "Qty" and "Unit". */
  readonly quantityLabel?: string
  readonly unitLabel?: string
  /** RGB channels in 0–1, matching pdf-lib's `rgb()` helper. */
  readonly accent: readonly [number, number, number]
}

const usdFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })
const percentFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

export const formatCurrency = (value: number): string => usdFormat.format(value)

export const formatPercent = (value: number): string => `${percentFormat.format(value)}%`

export const formatNumber = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits === 0 ? 0 : undefined,
  }).format(value)

export const formatFixed = (value: number, digits = 2): string =>
  new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)

export const roundMoney = (value: number): number => Math.round(value * 100) / 100

export const parseMoney = (value: string): number =>
  Number.parseFloat(value.replaceAll(",", "").trim())

/** One live editor row, before the amount is derived. */
export interface DocumentLineItemInput {
  readonly description: string
  readonly quantity: number
  readonly unitPrice: number
}

/**
 * Convert the old `lineItems` textarea value into repeatable rows. The legacy
 * page threw for a malformed row, but normalization cannot fail, so unusable
 * rows are skipped and the preset's default rows are used when none survive.
 */
export const parseLegacyLineItems = (
  text: string | undefined,
  fallback: ReadonlyArray<DocumentLineItemInput>,
): ReadonlyArray<DocumentLineItemInput> => {
  if (text === undefined) return [...fallback]
  const rows: Array<DocumentLineItemInput> = []
  for (const line of text.split(/\r?\n/u)) {
    const parts = line
      .trim()
      .split("|")
      .map((part) => part.trim())
    if (parts.length !== 3) continue
    const description = parts[0] ?? ""
    const quantity = parseMoney(parts[1] ?? "")
    const unitPrice = parseMoney(parts[2] ?? "")
    if (
      description.length === 0 ||
      !Number.isFinite(quantity) ||
      quantity <= 0 ||
      !Number.isFinite(unitPrice) ||
      unitPrice < 0
    ) {
      continue
    }
    rows.push({ description, quantity, unitPrice })
  }
  return rows.length > 0 ? rows : [...fallback]
}

export type DocumentDateResult =
  | { readonly ok: true; readonly date: Date }
  | { readonly ok: false; readonly message: string }

const DOCUMENT_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u
const documentDateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
})

/** Parse the frozen page's strict `YYYY-MM-DD` date at noon UTC. */
export const parseDocumentDate = (value: string): DocumentDateResult => {
  const match = DOCUMENT_DATE.exec(value.trim())
  if (match === null) {
    return { ok: false, message: "Use a date like 2026-12-04." }
  }
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return { ok: false, message: "That date does not exist. Use a date like 2026-12-04." }
  }
  return { ok: true, date }
}

export const formatDocumentDate = (date: Date): string => documentDateFormat.format(date)

export const addDocumentDays = (date: Date, days: number): Date => {
  const next = new Date(date.getTime())
  next.setUTCDate(next.getUTCDate() + days)
  return next
}

/** The frozen page's filename slug: ASCII-fold, lower-case, hyphenate. */
export const slugifyReference = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")

/** Parse `description | quantity | unit price` rows, one per non-blank line. */
export const parseLineItems = (text: string): LineItemsResult => {
  const rows = text
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
  if (rows.length === 0) {
    return { ok: false, message: "Add at least one line item: description | qty | unit price." }
  }

  const items: Array<LineItem> = []
  for (const [index, row] of rows.entries()) {
    const parts = row.split("|").map((part) => part.trim())
    if (parts.length !== 3) {
      return { ok: false, message: `Line ${index + 1}: use description | qty | unit price.` }
    }
    const description = parts[0] ?? ""
    const quantity = parseMoney(parts[1] ?? "")
    const unitPrice = parseMoney(parts[2] ?? "")
    if (description.length === 0) {
      return { ok: false, message: `Line ${index + 1}: add a description.` }
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { ok: false, message: `Line ${index + 1}: quantity must be above zero.` }
    }
    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { ok: false, message: `Line ${index + 1}: unit price must be zero or more.` }
    }
    items.push({
      description,
      quantity,
      unitPrice,
      amount: roundMoney(quantity * unitPrice),
    })
  }
  return { ok: true, items }
}

/** Discount comes off the subtotal before tax is calculated, as in v1. */
export const documentTotals = (
  items: ReadonlyArray<LineItem>,
  taxPercent: number,
  discountPercent: number,
): DocumentTotals => {
  const subtotal = items.reduce((sum, item) => sum + item.amount, 0)
  const discount = subtotal * (discountPercent / 100)
  const taxable = subtotal - discount
  const tax = taxable * (taxPercent / 100)
  return { subtotal, discount, tax, total: taxable + tax }
}

export const escapeHtml = (value: string): string =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")

const hexChannel = (value: number): string =>
  Math.round(Math.min(1, Math.max(0, value)) * 255)
    .toString(16)
    .padStart(2, "0")

const accentHex = (accent: readonly [number, number, number]): string =>
  `#${hexChannel(accent[0])}${hexChannel(accent[1])}${hexChannel(accent[2])}`

const metaHtml = (rows: ReadonlyArray<DocumentMeta>): string =>
  rows
    .map(
      (row) =>
        `<div class="meta-row"><dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd></div>`,
    )
    .join("")

const itemRowsHtml = (items: ReadonlyArray<LineItem>, showPrices: boolean): string =>
  items
    .map((item) => {
      const quantity = `<td class="number">${escapeHtml(formatNumber(item.quantity, 2))}</td>`
      if (!showPrices) {
        return `<tr><td>${escapeHtml(item.description)}</td>${quantity}</tr>`
      }
      return `<tr><td>${escapeHtml(item.description)}</td>${quantity}<td class="number">${escapeHtml(
        formatCurrency(item.unitPrice),
      )}</td><td class="number">${escapeHtml(formatCurrency(item.amount))}</td></tr>`
    })
    .join("")

const detailRowsHtml = (details: ReadonlyArray<DocumentMeta>): string =>
  details
    .map(
      (detail) =>
        `<div class="detail-row"><span>${escapeHtml(detail.label)}</span><strong>${escapeHtml(
          detail.value,
        )}</strong></div>`,
    )
    .join("")

const totalRowsHtml = (totals: ReadonlyArray<DocumentTotal>): string =>
  totals
    .map(
      (total) =>
        `<div class="total-row${total.strong === true ? " strong" : ""}"><span>${escapeHtml(
          total.label,
        )}</span><strong>${escapeHtml(total.value)}</strong></div>`,
    )
    .join("")

/**
 * Render a complete printable HTML document. Every user string is escaped;
 * the only interpolated attribute is a computed hex accent.
 */
export const renderHtml = (spec: DocumentSpec): string => {
  const items = spec.items ?? []
  const details = spec.details ?? []
  const note = (spec.note ?? "").replace(/\r\n?/gu, "\n").trim()
  const accent = accentHex(spec.accent)
  const showPrices = spec.showPrices !== false
  const quantityLabel = spec.quantityLabel ?? "Qty"
  const unitLabel = spec.unitLabel ?? "Unit"
  const table =
    items.length === 0
      ? ""
      : `<table><thead><tr><th>Description</th><th class="number">${escapeHtml(
          quantityLabel,
        )}</th>${
          showPrices
            ? `<th class="number">${escapeHtml(unitLabel)}</th><th class="number">Amount</th>`
            : ""
        }</tr></thead><tbody>${itemRowsHtml(items, showPrices)}</tbody></table>`
  const detailsBlock =
    details.length === 0 ? "" : `<section class="details">${detailRowsHtml(details)}</section>`
  const noteBlock =
    note.length === 0
      ? ""
      : `<section class="note"><h2>Notes</h2><p>${escapeHtml(note).replaceAll("\n", "<br>")}</p></section>`

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(spec.title)} ${escapeHtml(spec.reference)}</title>
<style>
:root { color-scheme: light; --accent: ${accent}; --ink: #211d17; --soft: #5c554a; --line: #c9bfae; --wash: #f0eae0; }
* { box-sizing: border-box; }
body { margin: 0; background: #fff; color: var(--ink); font: 14px/1.45 "Helvetica Neue", Helvetica, Arial, sans-serif; }
.sheet { width: min(210mm, 100%); min-height: 297mm; margin: 0 auto; padding: 18mm 16mm; background: #fff; }
header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 1px solid var(--line); padding-bottom: 16px; }
.brand { margin: 0 0 8px; color: var(--accent); font-size: 11px; font-weight: 700; letter-spacing: .14em; }
h1 { margin: 0; font-size: 30px; letter-spacing: -.02em; }
.reference { margin: 4px 0 0; color: var(--soft); }
dl { margin: 0; min-width: 180px; }
.meta-row { display: flex; justify-content: space-between; gap: 16px; margin-bottom: 8px; }
.meta-row dt { color: var(--soft); font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.meta-row dd { margin: 0; font-weight: 700; }
.party { margin: 26px 0 20px; }
.eyebrow { margin: 0 0 2px; color: var(--soft); font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.party h2 { margin: 0; font-size: 18px; }
table { width: 100%; border-collapse: collapse; }
th { padding: 8px; background: var(--wash); color: var(--soft); font-size: 10px; letter-spacing: .08em; text-align: left; text-transform: uppercase; }
td { padding: 10px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
.number { text-align: right; white-space: nowrap; }
.details { margin-top: 18px; }
.detail-row { display: flex; justify-content: space-between; gap: 16px; border-bottom: 1px solid var(--line); padding: 8px 0; }
.totals { width: min(280px, 100%); margin: 22px 0 0 auto; }
.total-row { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; color: var(--soft); }
.total-row strong { color: var(--ink); }
.total-row.strong { margin-top: 6px; border-top: 1px solid var(--line); padding-top: 12px; color: var(--ink); font-size: 18px; }
.note { margin-top: 28px; }
.note h2 { margin: 0 0 4px; color: var(--soft); font-size: 10px; letter-spacing: .08em; text-transform: uppercase; }
.note p { margin: 0; }
footer { margin-top: 42px; border-top: 1px solid var(--line); padding-top: 10px; color: var(--soft); font-size: 11px; }
@media print { body { print-color-adjust: exact; } .sheet { width: auto; min-height: 0; padding: 0; } }
@page { size: A4; margin: 16mm; }
</style>
</head>
<body>
<main class="sheet">
<header>
<div>
<p class="brand">LITEUTILS</p>
<h1>${escapeHtml(spec.title)}</h1>
<p class="reference">${escapeHtml(spec.reference)}</p>
</div>
<dl>${metaHtml(spec.meta)}</dl>
</header>
<section class="party">
<p class="eyebrow">${escapeHtml(spec.partyLabel)}</p>
<h2>${escapeHtml(spec.partyName)}</h2>
</section>
${table}
${detailsBlock}
<section class="totals">${totalRowsHtml(spec.totals)}</section>
${noteBlock}
<footer>${escapeHtml(spec.footer)}</footer>
</main>
</body>
</html>`
}

/** Make a string safe for the standard PDF fonts (WinAnsi-ish bytes). */
export const pdfSafe = (value: string): string =>
  value
    .replace(/\r?\n/gu, " ")
    .replaceAll("\t", " ")
    .replaceAll("\u2018", "'")
    .replaceAll("\u2019", "'")
    .replaceAll("\u201c", '"')
    .replaceAll("\u201d", '"')
    .replaceAll("\u2013", "-")
    .replaceAll("\u2014", "-")
    .replaceAll("\u2026", "...")
    .replaceAll("\u2022", "-")
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, "?")

/**
 * Render a document to PDF. `pdf-lib` is imported inside this async function
 * so the library is a lazily loaded dependency of the document pages.
 */
export const render = async (spec: DocumentSpec): Promise<Uint8Array> => {
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  type PdfPage = import("pdf-lib").PDFPage
  type PdfFont = import("pdf-lib").PDFFont
  type PdfColor = import("pdf-lib").RGB

  const pageWidth = 595.28
  const pageHeight = 841.89
  const margin = 54
  const contentWidth = pageWidth - margin * 2
  const document = await PDFDocument.create({ updateMetadata: false })
  const regular = await document.embedFont(StandardFonts.Helvetica)
  const bold = await document.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(0.129, 0.114, 0.09)
  const soft = rgb(0.361, 0.333, 0.29)
  const line = rgb(0.788, 0.749, 0.682)
  const wash = rgb(0.941, 0.918, 0.878)
  const accent = rgb(spec.accent[0], spec.accent[1], spec.accent[2])
  const showPrices = spec.showPrices !== false
  const quantityLabel = spec.quantityLabel ?? "Qty"
  const unitLabel = spec.unitLabel ?? "Unit"
  let page: PdfPage = document.addPage([pageWidth, pageHeight])
  const pages: Array<PdfPage> = [page]
  let y = pageHeight - margin

  const wrapText = (
    value: string,
    font: PdfFont,
    size: number,
    maxWidth: number,
  ): ReadonlyArray<string> => {
    const words = pdfSafe(value)
      .split(/\s+/u)
      .filter((word) => word.length > 0)
    const lines: Array<string> = []
    let current = ""
    for (const word of words) {
      const candidate = current.length === 0 ? word : `${current} ${word}`
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        current = candidate
        continue
      }
      if (current.length > 0) {
        lines.push(current)
        current = ""
      }
      let rest = word
      while (rest.length > 0 && font.widthOfTextAtSize(rest, size) > maxWidth) {
        let cut = rest.length
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) {
          cut -= 1
        }
        lines.push(rest.slice(0, cut))
        rest = rest.slice(cut)
      }
      current = rest
    }
    if (current.length > 0) lines.push(current)
    return lines.length > 0 ? lines : [""]
  }

  const drawText = (
    value: string,
    x: number,
    fromY: number,
    size: number,
    font: PdfFont,
    color: PdfColor,
  ): void => {
    page.drawText(pdfSafe(value), { x, y: fromY, size, font, color })
  }

  const drawRight = (
    value: string,
    rightX: number,
    fromY: number,
    size: number,
    font: PdfFont,
    color: PdfColor,
  ): void => {
    const text = pdfSafe(value)
    page.drawText(text, {
      x: rightX - font.widthOfTextAtSize(text, size),
      y: fromY,
      size,
      font,
      color,
    })
  }

  const drawRule = (fromY: number): void => {
    page.drawLine({
      start: { x: margin, y: fromY },
      end: { x: pageWidth - margin, y: fromY },
      thickness: 0.6,
      color: line,
    })
  }

  const addPage = (): void => {
    page = document.addPage([pageWidth, pageHeight])
    pages.push(page)
    page.drawText(pdfSafe(`${spec.title} · ${spec.reference}`), {
      x: margin,
      y: pageHeight - margin,
      size: 8,
      font: regular,
      color: soft,
    })
    y = pageHeight - margin - 24
  }

  const ensure = (space: number): void => {
    if (y - space < 74) addPage()
  }

  drawText("LITEUTILS", margin, pageHeight - margin - 4, 9, bold, accent)
  drawText(spec.title, margin, pageHeight - margin - 34, 26, bold, ink)
  drawText(spec.reference, margin, pageHeight - margin - 50, 10, regular, soft)
  let metaY = pageHeight - margin - 4
  for (const row of spec.meta) {
    drawRight(row.label.toUpperCase(), pageWidth - margin, metaY, 7, bold, soft)
    drawRight(row.value, pageWidth - margin, metaY - 11, 10, bold, ink)
    metaY -= 24
  }
  y = pageHeight - margin - 78
  drawRule(y)
  y -= 26
  drawText(spec.partyLabel.toUpperCase(), margin, y, 7.5, bold, soft)
  drawText(spec.partyName, margin, y - 17, 12, bold, ink)
  y -= 42

  const drawTableHeader = (): void => {
    page.drawRectangle({ x: margin, y: y - 7, width: contentWidth, height: 22, color: wash })
    drawText("DESCRIPTION", margin + 8, y, 7.5, bold, soft)
    drawRight(quantityLabel.toUpperCase(), 405, y, 7.5, bold, soft)
    if (showPrices) {
      drawRight(unitLabel.toUpperCase(), 475, y, 7.5, bold, soft)
      drawRight("AMOUNT", pageWidth - margin - 8, y, 7.5, bold, soft)
    }
    y -= 24
  }

  if (spec.items !== undefined && spec.items.length > 0) {
    drawTableHeader()
    for (const item of spec.items) {
      const descriptionLines = wrapText(item.description, regular, 9.5, 292)
      const rowHeight = Math.max(20, descriptionLines.length * 12 + 8)
      if (y - rowHeight < 80) {
        addPage()
        drawTableHeader()
      }
      descriptionLines.forEach((descriptionLine, index) => {
        drawText(descriptionLine, margin + 8, y - index * 12, 9.5, regular, ink)
      })
      drawRight(formatNumber(item.quantity, 2), 405, y, 9.5, regular, ink)
      if (showPrices) {
        drawRight(formatCurrency(item.unitPrice), 475, y, 9.5, regular, ink)
        drawRight(formatCurrency(item.amount), pageWidth - margin - 8, y, 9.5, bold, ink)
      }
      y -= rowHeight
      drawRule(y + 4)
    }
    y -= 10
  }

  if (spec.details !== undefined && spec.details.length > 0) {
    ensure(24 + spec.details.length * 20)
    for (const detail of spec.details) {
      drawText(detail.label.toUpperCase(), margin, y, 7.5, bold, soft)
      drawRight(detail.value, pageWidth - margin, y, 10, regular, ink)
      y -= 20
      drawRule(y + 6)
    }
    y -= 12
  }

  ensure(30 + spec.totals.length * 18)
  y -= 4
  const labelX = pageWidth - margin - 210
  for (const total of spec.totals) {
    const strong = total.strong === true
    if (strong) {
      y -= 6
      drawRule(y + 8)
      y -= 4
    }
    drawText(total.label, labelX, y, strong ? 10 : 9, strong ? bold : regular, strong ? ink : soft)
    drawRight(
      total.value,
      pageWidth - margin - 8,
      y,
      strong ? 13 : 10,
      strong ? bold : regular,
      ink,
    )
    y -= strong ? 22 : 16
  }

  if (spec.note !== undefined && spec.note.trim().length > 0) {
    ensure(70)
    y -= 12
    drawText("NOTES", margin, y, 7.5, bold, soft)
    y -= 14
    for (const noteLine of wrapText(spec.note, regular, 9, contentWidth)) {
      if (y < 66) addPage()
      drawText(noteLine, margin, y, 9, regular, ink)
      y -= 12
    }
  }

  pages.forEach((pdfPage, index) => {
    pdfPage.drawLine({
      start: { x: margin, y: 42 },
      end: { x: pageWidth - margin, y: 42 },
      thickness: 0.6,
      color: line,
    })
    pdfPage.drawText(pdfSafe(spec.footer), {
      x: margin,
      y: 30,
      size: 7.5,
      font: regular,
      color: soft,
    })
    const pageLabel = `Page ${index + 1} of ${pages.length}`
    pdfPage.drawText(pageLabel, {
      x: pageWidth - margin - regular.widthOfTextAtSize(pageLabel, 7.5),
      y: 30,
      size: 7.5,
      font: regular,
      color: soft,
    })
  })

  return document.save()
}

export const renderPdf = render
