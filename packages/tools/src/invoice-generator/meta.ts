import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DATE = "2026-12-04"
const DEFAULT_INVOICE_NUMBER = "INV-104"
const DEFAULT_CLIENT = "Acme Studio"
const DEFAULT_NOTES = "Thank you. Payment due within 14 days."
const DEFAULT_TAX_PERCENT = 20
const DEFAULT_DISCOUNT_PERCENT = 0

interface LineItemInput {
  readonly description: string
  readonly quantity: number
  readonly unitPrice: number
}

export const DEFAULT_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Brand design", quantity: 1, unitPrice: 1200 },
  { description: "Hosting", quantity: 12, unitPrice: 15 },
  { description: "Photo license", quantity: 3, unitPrice: 45 },
]

export const BILL_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Consulting session", quantity: 2, unitPrice: 400 },
  { description: "Printed materials", quantity: 4, unitPrice: 25 },
]

export const CREDIT_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Returned photo license", quantity: 1, unitPrice: 45 },
  { description: "Overcharged hosting", quantity: 2, unitPrice: 15 },
]

export const EXPENSE_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Client dinner", quantity: 1, unitPrice: 86.4 },
  { description: "Rail ticket", quantity: 1, unitPrice: 42 },
  { description: "Hotel night", quantity: 2, unitPrice: 145 },
]

export const HOURLY_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Design work", quantity: 37.5, unitPrice: 85 },
  { description: "Review call", quantity: 1.5, unitPrice: 85 },
]

export const PROFORMA_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Website redesign deposit", quantity: 1, unitPrice: 2400 },
  { description: "Discovery workshop", quantity: 2, unitPrice: 450 },
]

export const PURCHASE_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Paper stock", quantity: 20, unitPrice: 12.5 },
  { description: "Ink cartridges", quantity: 4, unitPrice: 38 },
]

export const DOCUMENT_TYPE_OPTIONS = [
  ["invoice", "Invoice"],
  ["bill", "Bill"],
  ["credit-note", "Credit note"],
  ["expense-report", "Expense report"],
  ["invoice-hours", "Hourly invoice"],
  ["proforma-invoice", "Proforma invoice"],
  ["purchase-order", "Purchase order"],
] as const

export type DocumentType = (typeof DOCUMENT_TYPE_OPTIONS)[number][0]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const parseMoney = (value: string): number => Number.parseFloat(value.replaceAll(",", "").trim())

const parseLegacyLineItems = (text: string | undefined): ReadonlyArray<LineItemInput> => {
  if (text === undefined) return DEFAULT_LINE_ITEMS
  const rows: Array<LineItemInput> = []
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
      description.length > 0 &&
      Number.isFinite(quantity) &&
      quantity > 0 &&
      Number.isFinite(unitPrice) &&
      unitPrice >= 0
    ) {
      rows.push({ description, quantity, unitPrice })
    }
  }
  return rows.length > 0 ? rows : DEFAULT_LINE_ITEMS
}

const dateOption = (value: string | undefined): string => {
  if (value === undefined) return DEFAULT_DATE
  const text = value.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(text)
  if (match === null) return DEFAULT_DATE
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day, 12))
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? text
    : DEFAULT_DATE
}

const lineItemField = F.list(
  "Line items",
  {
    description: F.text("Description", ""),
    quantity: F.number("Qty", 1, { min: 0, step: 1 }),
    unitPrice: F.number("Unit price", 0, { min: 0, step: 0.01, prefix: "$" }),
  },
  DEFAULT_LINE_ITEMS,
  {
    itemLabel: "Line item",
    min: 1,
    hint: "One row per item: description, quantity and unit price.",
  },
)

/**
 * Replaces the frozen Invoice Pad page and adds the other business document
 * presets that share its line-item contract. The old ids, defaults, totals
 * order, filename and legacy option mapping are unchanged; the extra document
 * types are selected by a locked `documentType` and their own reference and
 * party fields, so every page keeps a plain, accurate label.
 */
export const meta = defineMeta({
  id: "invoice-generator",
  kind: "compute",
  layout: "form",
  icon: "receipt",
  output: "text",
  fields: {
    documentType: F.choice("Document type", "invoice", DOCUMENT_TYPE_OPTIONS),
    clientName: F.text("Client name", DEFAULT_CLIENT, {
      visibleWhen: {
        field: "documentType",
        is: ["invoice", "bill", "credit-note", "invoice-hours", "proforma-invoice"],
      },
    }),
    vendorName: F.text("Vendor", "Northwind Supply", {
      visibleWhen: { field: "documentType", is: ["purchase-order"] },
    }),
    employeeName: F.text("Submitted by", "Jordan Lee", {
      visibleWhen: { field: "documentType", is: ["expense-report"] },
    }),
    invoiceNumber: F.text("Invoice number", DEFAULT_INVOICE_NUMBER, {
      visibleWhen: { field: "documentType", is: ["invoice", "invoice-hours"] },
    }),
    billNumber: F.text("Bill number", "BILL-104", {
      visibleWhen: { field: "documentType", is: ["bill"] },
    }),
    creditNoteNumber: F.text("Credit note number", "CN-104", {
      visibleWhen: { field: "documentType", is: ["credit-note"] },
    }),
    reportNumber: F.text("Report number", "EXP-104", {
      visibleWhen: { field: "documentType", is: ["expense-report"] },
    }),
    proformaNumber: F.text("Proforma number", "PI-104", {
      visibleWhen: { field: "documentType", is: ["proforma-invoice"] },
    }),
    poNumber: F.text("Purchase order number", "PO-104", {
      visibleWhen: { field: "documentType", is: ["purchase-order"] },
    }),
    date: F.date("Document date", DEFAULT_DATE, { hint: "Use YYYY-MM-DD." }),
    lineItems: lineItemField,
    taxPercent: F.number("Tax", DEFAULT_TAX_PERCENT, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
    }),
    discountPercent: F.number("Discount", DEFAULT_DISCOUNT_PERCENT, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
    }),
    notes: F.text("Notes", DEFAULT_NOTES, { multiline: true }),
  },
  presets: [
    {
      slug: "invoice-generator",
      name: "Invoice Generator",
      description: "Line-item invoices with tax and discounts.",
      category: "business",
      keywords: ["invoice", "invoice generator", "line items", "tax invoice", "discount"],
      locked: { documentType: "invoice" },
      legacySlugs: [],
      copy: {
        example: "3 items, 20% tax → $1,818.00 invoice",
        howTo: [
          "Enter the client, invoice number and date",
          "Add line-item rows with a quantity and unit price",
          "Set tax and discount, then download the finished PDF",
        ],
        faq: [
          {
            q: "Does it store my client data?",
            a: "Only in this tab until you clear it.",
          },
          {
            q: "When is tax applied?",
            a: "The discount comes off the subtotal first, then tax is calculated on the discounted amount.",
          },
          {
            q: "Is this a tax invoice?",
            a: "No. It is a printable template you fill with your own figures. It is not tax, legal or accounting advice, and it is not certified as compliant with any jurisdiction's invoice rules.",
          },
        ],
      },
    },
    {
      slug: "bill-generator",
      name: "Simple Bill Generator",
      description: "Create a simple itemised bill with your own amounts and download it as a PDF.",
      category: "business",
      keywords: ["bill generator", "simple bill", "itemised bill", "bill template", "pdf bill"],
      locked: { documentType: "bill" },
      defaults: {
        billNumber: "BILL-104",
        lineItems: BILL_LINE_ITEMS,
        taxPercent: 0,
        discountPercent: 0,
        notes: "Please pay within 14 days.",
      },
      copy: {
        example: "2 bill lines, no tax → $900.00 bill",
        howTo: [
          "Enter who the bill is for and its reference number",
          "Add each item, quantity and unit price",
          "Download the finished PDF bill",
        ],
        faq: [
          {
            q: "Is this an official bill?",
            a: "No. It is a printable template using the figures you enter. It is not a tax invoice, accounting record or legal advice, and it is not certified for any jurisdiction.",
          },
          {
            q: "What currency is used?",
            a: "Amounts are US dollars, shown to two decimal places. Line amounts are rounded to cents; tax and discounts are calculated from the unrounded subtotal, so a displayed total can differ by one cent from adding the rounded lines.",
          },
        ],
      },
    },
    {
      slug: "credit-note",
      name: "Credit Note",
      description:
        "Build a credit note template for returned or reduced items and save it as a PDF.",
      category: "business",
      keywords: ["credit note", "credit note template", "refund note", "returned items", "pdf"],
      locked: { documentType: "credit-note" },
      defaults: {
        creditNoteNumber: "CN-104",
        lineItems: CREDIT_LINE_ITEMS,
        taxPercent: 0,
        discountPercent: 0,
        notes: "Credit against invoice INV-104 for returned items. Not a tax document.",
      },
      copy: {
        example: "2 returned items, no tax → $75.00 credit note",
        howTo: [
          "Enter the client and credit note number",
          "List the items being credited with their quantities and values",
          "Download the PDF and keep it with your own records",
        ],
        faq: [
          {
            q: "Does this reduce an invoice automatically?",
            a: "No. It is a separate printable template. Enter the original invoice reference in the notes, then apply the credit in your own accounting system.",
          },
          {
            q: "Is this a tax credit document?",
            a: "No. It is not tax, legal or accounting advice and it is not certified as compliant. Check how credits and tax adjustments must be recorded where you operate.",
          },
          {
            q: "How are amounts rounded?",
            a: "Amounts are US dollars shown to two decimal places. Each line is rounded to cents; tax and discount are calculated from the unrounded subtotal, so a displayed total can differ by one cent from a hand sum.",
          },
        ],
      },
    },
    {
      slug: "expense-report",
      name: "Expense Report",
      description: "Total a list of business expenses and print a simple expense report PDF.",
      category: "business",
      keywords: ["expense report", "expense template", "business expenses", "reimbursement", "pdf"],
      locked: { documentType: "expense-report", taxPercent: 0, discountPercent: 0 },
      defaults: {
        reportNumber: "EXP-104",
        employeeName: "Jordan Lee",
        lineItems: EXPENSE_LINE_ITEMS,
        notes: "Receipts are kept separately and are not attached.",
      },
      copy: {
        example: "3 expenses → $418.40 total",
        howTo: [
          "Enter who is claiming and the report number",
          "List each expense with a quantity and unit cost",
          "Download the PDF report for your own records",
        ],
        faq: [
          {
            q: "Does this attach receipts?",
            a: "No. The report lists the figures you enter and leaves receipts separate. It is not an approved claim, a tax record or accounting advice.",
          },
          {
            q: "Why are tax and discount hidden?",
            a: "An expense report lists amounts already paid or owed, so this preset fixes both rates at zero. Enter the tax-inclusive cost in the unit cost column if that is what you paid.",
          },
          {
            q: "What currency is used?",
            a: "Every amount is US dollars shown to two decimal places. Line amounts are rounded to cents, and the total is the sum of those rounded lines.",
          },
        ],
      },
    },
    {
      slug: "invoice-hours",
      name: "Timesheet to Invoice",
      description: "Turn hours and an hourly rate into an itemised invoice you can download.",
      category: "business",
      keywords: [
        "timesheet invoice",
        "hourly invoice",
        "hours to invoice",
        "time and materials",
        "pdf",
      ],
      locked: { documentType: "invoice-hours" },
      defaults: {
        invoiceNumber: "INV-204",
        lineItems: HOURLY_LINE_ITEMS,
        taxPercent: 0,
        discountPercent: 0,
        notes: "Hours at the agreed hourly rate. Payment due within 14 days.",
      },
      copy: {
        example: "39 hours at $85 → $3,315.00 invoice",
        howTo: [
          "Enter the client and invoice number",
          "Add each time entry with its hours and hourly rate",
          "Download the PDF invoice",
        ],
        faq: [
          {
            q: "Do I upload a timesheet?",
            a: "No. You type the hours and rate into the line items. The page is a deterministic calculator and document template, not a file reader.",
          },
          {
            q: "Is this a compliant invoice?",
            a: "No. It is a printable template using your figures, not tax, legal or accounting advice, and it is not certified as compliant with any jurisdiction's invoice rules.",
          },
          {
            q: "How are fractional hours rounded?",
            a: "Hours keep the value you enter, such as 37.5. Each line amount is hours multiplied by the rate and rounded to cents; totals are built from those rounded line amounts.",
          },
        ],
      },
    },
    {
      slug: "proforma-invoice",
      name: "Proforma Invoice",
      description: "Prepare a proforma invoice template with line items, tax and a PDF download.",
      category: "business",
      keywords: [
        "proforma invoice",
        "proforma template",
        "advance invoice",
        "quotation invoice",
        "pdf",
      ],
      locked: { documentType: "proforma-invoice" },
      defaults: {
        proformaNumber: "PI-104",
        lineItems: PROFORMA_LINE_ITEMS,
        taxPercent: 0,
        discountPercent: 0,
        notes: "Proforma only. Not a tax invoice or a demand for payment.",
      },
      copy: {
        example: "2 proforma lines, no tax → $3,300.00",
        howTo: [
          "Enter the client and proforma number",
          "Add the expected items and prices",
          "Download the PDF as a preview, not a final invoice",
        ],
        faq: [
          {
            q: "Is a proforma invoice a real invoice?",
            a: "No. It is a preview of a possible sale. It is not a tax invoice, a demand for payment or a contract, and this template is not certified for any jurisdiction.",
          },
          {
            q: "What currency and rounding are used?",
            a: "Amounts are US dollars to two decimal places. Line amounts are rounded to cents; tax and discount use the unrounded subtotal, so a displayed total can differ by one cent from a hand sum.",
          },
        ],
      },
    },
    {
      slug: "purchase-order",
      name: "Purchase Order Generator",
      description:
        "Fill a purchase order template with a vendor, order lines and totals, then download a PDF.",
      category: "business",
      keywords: ["purchase order", "po generator", "po template", "vendor order", "procurement"],
      locked: { documentType: "purchase-order" },
      defaults: {
        poNumber: "PO-104",
        vendorName: "Northwind Supply",
        lineItems: PURCHASE_LINE_ITEMS,
        taxPercent: 0,
        discountPercent: 0,
        notes: "Send an order confirmation before dispatch.",
      },
      copy: {
        example: "2 order lines, no tax → $402.00 purchase order",
        howTo: [
          "Enter the vendor and purchase order number",
          "Add the items, quantities and agreed unit prices",
          "Download the PDF and send it through your own approval process",
        ],
        faq: [
          {
            q: "Is this a binding purchase contract?",
            a: "No. It is a printable template, not a contract, approval record or legal advice. Your own terms and authorised sign-off still apply.",
          },
          {
            q: "Does it send the order to the vendor?",
            a: "No. Everything stays in this tab. Download the PDF and send it with whatever process you already use.",
          },
          {
            q: "What currency is used?",
            a: "Amounts are US dollars shown to two decimal places. Line amounts are rounded to cents; tax and discount use the unrounded subtotal.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    clientName: options["clientName"] ?? DEFAULT_CLIENT,
    invoiceNumber: options["invoiceNumber"] ?? DEFAULT_INVOICE_NUMBER,
    date: dateOption(options["date"]),
    lineItems: parseLegacyLineItems(options["lineItems"]),
    taxPercent: numberOption(options["taxPercent"], DEFAULT_TAX_PERCENT),
    discountPercent: numberOption(options["discountPercent"], DEFAULT_DISCOUNT_PERCENT),
    notes: options["notes"] ?? DEFAULT_NOTES,
  }),
})
