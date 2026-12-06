import { B, defineCompute, type ValuesOf } from "@liteutils/toolkit"
import {
  addDocumentDays,
  documentTotals,
  formatCurrency,
  formatDocumentDate,
  formatNumber,
  formatPercent,
  parseDocumentDate,
  render,
  renderHtml,
  slugifyReference,
  type DocumentLineItemInput,
  type DocumentSpec,
  type LineItem,
} from "../_shared/document.ts"
import { meta } from "./meta.ts"

type QuoteValues = ValuesOf<typeof meta.fields>

type BuiltQuote =
  | {
      readonly ok: true
      readonly spec: DocumentSpec
      readonly fileName: string
      readonly text: string
      readonly subtotal: number
      readonly discount: number
      readonly tax: number
      readonly total: number
      readonly items: ReadonlyArray<LineItem>
      readonly discountPercent: number
      readonly taxPercent: number
      readonly validityDays: number
      readonly date: Date
      readonly expiry: Date
    }
  | { readonly ok: false; readonly message: string }

const lineItemsOf = (
  rows: ReadonlyArray<DocumentLineItemInput>,
):
  | { readonly ok: true; readonly items: ReadonlyArray<LineItem> }
  | { readonly ok: false; readonly message: string } => {
  if (rows.length === 0) {
    return { ok: false, message: "Add at least one line item: description | qty | unit price." }
  }
  const items: Array<LineItem> = []
  for (const [index, row] of rows.entries()) {
    const description = row.description.trim()
    if (description.length === 0) {
      return { ok: false, message: `Line ${index + 1}: add a description.` }
    }
    if (!Number.isFinite(row.quantity) || row.quantity <= 0) {
      return { ok: false, message: `Line ${index + 1}: quantity must be above zero.` }
    }
    if (!Number.isFinite(row.unitPrice) || row.unitPrice < 0) {
      return { ok: false, message: `Line ${index + 1}: unit price must be zero or more.` }
    }
    items.push({
      description,
      quantity: row.quantity,
      unitPrice: row.unitPrice,
      amount: Math.round(row.quantity * row.unitPrice * 100) / 100,
    })
  }
  return { ok: true, items }
}

const build = (values: QuoteValues): BuiltQuote => {
  const clientName = values.clientName.trim()
  if (clientName.length === 0) {
    return { ok: false, message: "Add the client name." }
  }
  const quoteNumber = values.quoteNumber.trim()
  if (quoteNumber.length === 0) {
    return { ok: false, message: "Add a quote number." }
  }
  if (values.date.trim().length === 0) {
    return { ok: false, message: "Add the quote date as YYYY-MM-DD." }
  }
  const parsedDate = parseDocumentDate(values.date)
  if (!parsedDate.ok) return { ok: false, message: parsedDate.message }
  if (!Number.isFinite(values.validityDays) || values.validityDays <= 0) {
    return { ok: false, message: "Validity must be at least one day." }
  }
  const validityDays = Math.round(values.validityDays)
  if (validityDays < 1) return { ok: false, message: "Validity must be at least one day." }
  const lineItems = lineItemsOf(values.lineItems)
  if (!lineItems.ok) return lineItems
  if (!Number.isFinite(values.taxPercent) || values.taxPercent < 0) {
    return { ok: false, message: "The tax percentage cannot be negative." }
  }
  if (!Number.isFinite(values.discountPercent) || values.discountPercent < 0) {
    return { ok: false, message: "The discount percentage cannot be negative." }
  }
  if (values.taxPercent > 100 || values.discountPercent > 100) {
    return { ok: false, message: "Keep tax and discount at 100% or less." }
  }

  const totals = documentTotals(lineItems.items, values.taxPercent, values.discountPercent)
  const expiry = addDocumentDays(parsedDate.date, validityDays)
  const date = formatDocumentDate(parsedDate.date)
  const validUntil = formatDocumentDate(expiry)
  const note = values.notes.trim()
  const totalsRows: Array<{ label: string; value: string; strong?: boolean }> = [
    { label: "Subtotal", value: formatCurrency(totals.subtotal) },
  ]
  if (values.discountPercent > 0) {
    totalsRows.push({
      label: `Discount (${formatPercent(values.discountPercent)})`,
      value: `-${formatCurrency(totals.discount)}`,
    })
  }
  if (values.taxPercent > 0) {
    totalsRows.push({
      label: `Tax (${formatPercent(values.taxPercent)})`,
      value: formatCurrency(totals.tax),
    })
  }
  totalsRows.push({ label: "Total", value: formatCurrency(totals.total), strong: true })
  const spec: DocumentSpec = {
    title: "QUOTE",
    reference: quoteNumber,
    meta: [
      { label: "Quote no.", value: quoteNumber },
      { label: "Date", value: date },
      { label: "Valid until", value: validUntil },
    ],
    partyLabel: "Prepared for",
    partyName: clientName,
    items: lineItems.items,
    totals: totalsRows,
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    accent: [0.478, 0.62, 0.494],
  }
  const fileName = `quote-${slugifyReference(quoteNumber) || "draft"}.pdf`
  const text = [
    `Quote ${quoteNumber} for ${clientName}`,
    `Date: ${date}`,
    `Valid until: ${validUntil} (${validityDays} days)`,
    `Items: ${lineItems.items.length}`,
    `Subtotal: ${formatCurrency(totals.subtotal)}`,
    ...(values.discountPercent > 0
      ? [`Discount (${formatPercent(values.discountPercent)}): -${formatCurrency(totals.discount)}`]
      : []),
    ...(values.taxPercent > 0
      ? [`Tax (${formatPercent(values.taxPercent)}): ${formatCurrency(totals.tax)}`]
      : []),
    `Total: ${formatCurrency(totals.total)}`,
    `PDF: ${fileName}`,
  ].join("\n")

  return {
    ok: true,
    spec,
    fileName,
    text,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    items: lineItems.items,
    discountPercent: values.discountPercent,
    taxPercent: values.taxPercent,
    validityDays,
    date: parsedDate.date,
    expiry,
  }
}

const invalid = (message: string) => ({
  blocks: [B.notice("error", "Check the quote.", message)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const built = build(values)
    if (!built.ok) return invalid(built.message)

    const stats: Array<readonly [string, string]> = [["Subtotal", formatCurrency(built.subtotal)]]
    if (built.discountPercent > 0) {
      stats.push([
        `Discount (${formatPercent(built.discountPercent)})`,
        `-${formatCurrency(built.discount)}`,
      ])
    }
    if (built.taxPercent > 0) {
      stats.push([`Tax (${formatPercent(built.taxPercent)})`, formatCurrency(built.tax)])
    }
    stats.push(["Valid until", formatDocumentDate(built.expiry)])
    stats.push(["Line items", String(built.items.length)])

    return {
      primaryText: built.text,
      blocks: [
        B.metric("Total", formatCurrency(built.total), {
          caption: `${built.items.length} line ${built.items.length === 1 ? "item" : "items"} · valid until ${formatDocumentDate(built.expiry)}`,
        }),
        B.stats(stats),
        B.table(
          [
            "Description",
            { label: "Qty", align: "end" },
            { label: "Unit price", align: "end" },
            { label: "Amount", align: "end" },
          ],
          built.items.map((item) => [
            item.description,
            formatNumber(item.quantity, 2),
            formatCurrency(item.unitPrice),
            formatCurrency(item.amount),
          ]),
          { title: "Line items", csvName: "quote-items.csv" },
        ),
        B.html(renderHtml(built.spec)),
      ],
    }
  },
  actions: {
    pdf: {
      label: "Download PDF",
      run: async (values) => {
        const built = build(values)
        if (!built.ok) throw new Error(built.message)
        const bytes = await render(built.spec)
        return B.file(
          built.fileName,
          "application/pdf",
          new Blob([new Uint8Array(bytes)], { type: "application/pdf" }),
          { caption: `Quote ${built.spec.reference}` },
        )
      },
    },
  },
})
