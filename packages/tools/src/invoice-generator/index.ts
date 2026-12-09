import { B, defineCompute, type Block, type ValuesOf } from "@liteutils/toolkit"
import {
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
import { meta, type DocumentType } from "./meta.ts"

type InvoiceValues = ValuesOf<typeof meta.fields>

type PartyField = "clientName" | "vendorName" | "employeeName"
type ReferenceField =
  | "invoiceNumber"
  | "billNumber"
  | "creditNoteNumber"
  | "reportNumber"
  | "proformaNumber"
  | "poNumber"

interface DocumentConfig {
  readonly title: string
  readonly partyLabel: string
  readonly partyField: PartyField
  readonly referenceLabel: string
  readonly referenceField: ReferenceField
  readonly referenceName: string
  readonly missingParty: string
  readonly textNoun: string
  readonly totalLabel: string
  readonly metricLabel: string
  readonly tableTitle: string
  readonly itemLabel: string
  readonly itemLabelPlural: string
  readonly itemsStat: string
  readonly quantityLabel: string
  readonly unitLabel: string
  readonly csvName: string
  readonly filePrefix: string
  /** Show the "template, not advice" notice under the preview. */
  readonly templateNotice: boolean
}

const DOCUMENT_CONFIG: Readonly<Record<DocumentType, DocumentConfig>> = {
  invoice: {
    title: "INVOICE",
    partyLabel: "Bill to",
    partyField: "clientName",
    referenceLabel: "Invoice no.",
    referenceField: "invoiceNumber",
    referenceName: "invoice number",
    missingParty: "Add the client name.",
    textNoun: "Invoice",
    totalLabel: "Total",
    metricLabel: "Total",
    tableTitle: "Line items",
    itemLabel: "line item",
    itemLabelPlural: "line items",
    itemsStat: "Line items",
    quantityLabel: "Qty",
    unitLabel: "Unit price",
    csvName: "invoice-items.csv",
    filePrefix: "invoice",
    templateNotice: false,
  },
  bill: {
    title: "BILL",
    partyLabel: "Bill to",
    partyField: "clientName",
    referenceLabel: "Bill no.",
    referenceField: "billNumber",
    referenceName: "bill number",
    missingParty: "Add the client name.",
    textNoun: "Bill",
    totalLabel: "Total",
    metricLabel: "Bill total",
    tableTitle: "Line items",
    itemLabel: "line item",
    itemLabelPlural: "line items",
    itemsStat: "Line items",
    quantityLabel: "Qty",
    unitLabel: "Unit price",
    csvName: "bill-items.csv",
    filePrefix: "bill",
    templateNotice: true,
  },
  "credit-note": {
    title: "CREDIT NOTE",
    partyLabel: "Credit to",
    partyField: "clientName",
    referenceLabel: "Credit note no.",
    referenceField: "creditNoteNumber",
    referenceName: "credit note number",
    missingParty: "Add the client name.",
    textNoun: "Credit note",
    totalLabel: "Credit total",
    metricLabel: "Credit total",
    tableTitle: "Credited items",
    itemLabel: "credit line",
    itemLabelPlural: "credit lines",
    itemsStat: "Credit lines",
    quantityLabel: "Qty",
    unitLabel: "Unit price",
    csvName: "credit-note-items.csv",
    filePrefix: "credit-note",
    templateNotice: true,
  },
  "expense-report": {
    title: "EXPENSE REPORT",
    partyLabel: "Submitted by",
    partyField: "employeeName",
    referenceLabel: "Report no.",
    referenceField: "reportNumber",
    referenceName: "report number",
    missingParty: "Add who is submitting the report.",
    textNoun: "Expense report",
    totalLabel: "Total",
    metricLabel: "Total expenses",
    tableTitle: "Expenses",
    itemLabel: "expense",
    itemLabelPlural: "expenses",
    itemsStat: "Expenses",
    quantityLabel: "Qty",
    unitLabel: "Unit cost",
    csvName: "expense-report-items.csv",
    filePrefix: "expense-report",
    templateNotice: true,
  },
  "invoice-hours": {
    title: "INVOICE",
    partyLabel: "Bill to",
    partyField: "clientName",
    referenceLabel: "Invoice no.",
    referenceField: "invoiceNumber",
    referenceName: "invoice number",
    missingParty: "Add the client name.",
    textNoun: "Invoice",
    totalLabel: "Invoice total",
    metricLabel: "Invoice total",
    tableTitle: "Hours worked",
    itemLabel: "time entry",
    itemLabelPlural: "time entries",
    itemsStat: "Time entries",
    quantityLabel: "Hours",
    unitLabel: "Rate",
    csvName: "invoice-hours-items.csv",
    filePrefix: "invoice",
    templateNotice: true,
  },
  "proforma-invoice": {
    title: "PROFORMA INVOICE",
    partyLabel: "Bill to",
    partyField: "clientName",
    referenceLabel: "Proforma no.",
    referenceField: "proformaNumber",
    referenceName: "proforma number",
    missingParty: "Add the client name.",
    textNoun: "Proforma invoice",
    totalLabel: "Total",
    metricLabel: "Proforma total",
    tableTitle: "Line items",
    itemLabel: "line item",
    itemLabelPlural: "line items",
    itemsStat: "Line items",
    quantityLabel: "Qty",
    unitLabel: "Unit price",
    csvName: "proforma-items.csv",
    filePrefix: "proforma-invoice",
    templateNotice: true,
  },
  "purchase-order": {
    title: "PURCHASE ORDER",
    partyLabel: "Vendor",
    partyField: "vendorName",
    referenceLabel: "PO no.",
    referenceField: "poNumber",
    referenceName: "purchase order number",
    missingParty: "Add the vendor.",
    textNoun: "Purchase order",
    totalLabel: "Order total",
    metricLabel: "Order total",
    tableTitle: "Order lines",
    itemLabel: "order line",
    itemLabelPlural: "order lines",
    itemsStat: "Order lines",
    quantityLabel: "Qty",
    unitLabel: "Unit price",
    csvName: "purchase-order-items.csv",
    filePrefix: "purchase-order",
    templateNotice: true,
  },
}

const configOf = (type: string): DocumentConfig | undefined => {
  if (!Object.hasOwn(DOCUMENT_CONFIG, type)) return undefined
  return DOCUMENT_CONFIG[type as DocumentType]
}

type BuiltInvoice =
  | {
      readonly ok: true
      readonly spec: DocumentSpec
      readonly config: DocumentConfig
      readonly fileName: string
      readonly text: string
      readonly subtotal: number
      readonly discount: number
      readonly tax: number
      readonly total: number
      readonly items: ReadonlyArray<LineItem>
      readonly discountPercent: number
      readonly taxPercent: number
      readonly date: Date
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

const build = (values: InvoiceValues): BuiltInvoice => {
  const config = configOf(typeof values.documentType === "string" ? values.documentType : "invoice")
  if (config === undefined) {
    return { ok: false, message: "Choose a document type." }
  }
  const partyName = values[config.partyField].trim()
  if (partyName.length === 0) {
    return { ok: false, message: config.missingParty }
  }
  const reference = values[config.referenceField].trim()
  if (reference.length === 0) {
    return { ok: false, message: `Add a ${config.referenceName}.` }
  }
  const parsedDate = parseDocumentDate(values.date)
  if (!parsedDate.ok) return { ok: false, message: parsedDate.message }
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
  if (
    ![totals.subtotal, totals.discount, totals.tax, totals.total].every(
      (amount) => Number.isFinite(amount) && Math.abs(amount) <= Number.MAX_SAFE_INTEGER,
    )
  ) {
    return { ok: false, message: "Those amounts are too large to calculate." }
  }
  const note = values.notes.trim()
  const date = formatDocumentDate(parsedDate.date)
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
  totalsRows.push({ label: config.totalLabel, value: formatCurrency(totals.total), strong: true })
  const spec: DocumentSpec = {
    title: config.title,
    reference,
    meta: [
      { label: config.referenceLabel, value: reference },
      { label: "Date", value: date },
    ],
    partyLabel: config.partyLabel,
    partyName,
    items: lineItems.items,
    totals: totalsRows,
    ...(note.length > 0 ? { note } : {}),
    footer: "Generated locally with Liteutils. Nothing was uploaded.",
    quantityLabel: config.quantityLabel,
    unitLabel: config.unitLabel,
    accent: [0.478, 0.62, 0.494],
  }
  const fileName = `${config.filePrefix}-${slugifyReference(reference) || "draft"}.pdf`
  const text = [
    `${config.textNoun} ${reference} for ${partyName}`,
    `Date: ${date}`,
    `Items: ${lineItems.items.length}`,
    `Subtotal: ${formatCurrency(totals.subtotal)}`,
    ...(values.discountPercent > 0
      ? [`Discount (${formatPercent(values.discountPercent)}): -${formatCurrency(totals.discount)}`]
      : []),
    ...(values.taxPercent > 0
      ? [`Tax (${formatPercent(values.taxPercent)}): ${formatCurrency(totals.tax)}`]
      : []),
    `${config.totalLabel}: ${formatCurrency(totals.total)}`,
    `PDF: ${fileName}`,
  ].join("\n")

  return {
    ok: true,
    spec,
    config,
    fileName,
    text,
    subtotal: totals.subtotal,
    discount: totals.discount,
    tax: totals.tax,
    total: totals.total,
    items: lineItems.items,
    discountPercent: values.discountPercent,
    taxPercent: values.taxPercent,
    date: parsedDate.date,
  }
}

const invalid = (message: string) => ({
  blocks: [B.notice("error", "Check the document.", message)],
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
    stats.push([built.config.itemsStat, String(built.items.length)])

    const blocks: Array<Block> = [
      B.metric(built.config.metricLabel, formatCurrency(built.total), {
        caption: `${built.items.length} ${
          built.items.length === 1 ? built.config.itemLabel : built.config.itemLabelPlural
        } · ${formatDocumentDate(built.date)}`,
      }),
      B.stats(stats),
      B.table(
        [
          "Description",
          { label: built.config.quantityLabel, align: "end" },
          { label: built.config.unitLabel, align: "end" },
          { label: "Amount", align: "end" },
        ],
        built.items.map((item) => [
          item.description,
          formatNumber(item.quantity, 2),
          formatCurrency(item.unitPrice),
          formatCurrency(item.amount),
        ]),
        { title: built.config.tableTitle, csvName: built.config.csvName },
      ),
      B.html(renderHtml(built.spec)),
    ]
    if (built.config.templateNotice) {
      blocks.push(
        B.notice(
          "info",
          "A template, not a tax document.",
          "You entered every figure. This printable document is not tax, legal or accounting advice, and it is not certified as compliant with any jurisdiction's rules.",
        ),
      )
    }

    return { primaryText: built.text, blocks }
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
          { caption: `${built.config.textNoun} ${built.spec.reference}` },
        )
      },
    },
  },
})
