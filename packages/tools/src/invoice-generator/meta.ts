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

/**
 * Replaces the frozen Invoice Pad page. The old textarea becomes repeatable
 * line-item rows, while the ids, defaults, discount-before-tax math and copy
 * stay the same. The PDF is rendered only when its action is pressed.
 */
export const meta = defineMeta({
  id: "invoice-generator",
  kind: "compute",
  layout: "form",
  icon: "receipt",
  output: "text",
  fields: {
    clientName: F.text("Client name", DEFAULT_CLIENT),
    invoiceNumber: F.text("Invoice number", DEFAULT_INVOICE_NUMBER),
    date: F.date("Invoice date", DEFAULT_DATE, { hint: "Use YYYY-MM-DD." }),
    lineItems: F.list(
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
    ),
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
