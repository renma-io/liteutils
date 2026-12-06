import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DATE = "2026-12-04"
const DEFAULT_QUOTE_NUMBER = "Q-104"
const DEFAULT_CLIENT = "Acme Studio"
const DEFAULT_NOTES = "Prices are valid until the date above."
const DEFAULT_TAX_PERCENT = 0
const DEFAULT_DISCOUNT_PERCENT = 0
const DEFAULT_VALIDITY_DAYS = 30

interface LineItemInput {
  readonly description: string
  readonly quantity: number
  readonly unitPrice: number
}

export const DEFAULT_LINE_ITEMS: ReadonlyArray<LineItemInput> = [
  { description: "Website redesign", quantity: 1, unitPrice: 4800 },
  { description: "Copywriting", quantity: 6, unitPrice: 150 },
  { description: "Launch support", quantity: 2, unitPrice: 300 },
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
 * Replaces the frozen Quote Pad page. The old textarea becomes repeatable
 * rows; the validity date keeps the old UTC day arithmetic and the PDF is
 * rendered only when its action is pressed.
 */
export const meta = defineMeta({
  id: "quote-generator",
  kind: "compute",
  layout: "form",
  icon: "receipt",
  output: "text",
  fields: {
    clientName: F.text("Client name", DEFAULT_CLIENT),
    quoteNumber: F.text("Quote number", DEFAULT_QUOTE_NUMBER),
    date: F.date("Quote date", DEFAULT_DATE, { hint: "Use YYYY-MM-DD." }),
    validityDays: F.number("Valid for", DEFAULT_VALIDITY_DAYS, {
      min: 1,
      max: 365,
      step: 1,
      unit: "days",
    }),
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
      slug: "quote-generator",
      name: "Quote / Estimate Generator",
      description: "Price quotes with validity dates.",
      category: "business",
      keywords: ["quote", "quote generator", "estimate", "price quote", "validity date"],
      legacySlugs: [],
      copy: {
        example: "Quote #104, valid 30 days → $6,300.00",
        howTo: [
          "Enter the client, quote number and quote date",
          "Add line-item rows and choose how many days the quote stays valid",
          "Set tax and discount, then download the finished PDF",
        ],
        faq: [
          {
            q: "Can I convert a quote to an invoice?",
            a: "Not yet. Export and duplicate.",
          },
          {
            q: "How is the validity date counted?",
            a: "The valid-for days are added to the quote date in UTC, so the printed expiry is one calendar date later for every day entered.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    clientName: options["clientName"] ?? DEFAULT_CLIENT,
    quoteNumber: options["quoteNumber"] ?? DEFAULT_QUOTE_NUMBER,
    date: dateOption(options["date"]),
    validityDays: numberOption(options["validityDays"], DEFAULT_VALIDITY_DAYS),
    lineItems: parseLegacyLineItems(options["lineItems"]),
    taxPercent: numberOption(options["taxPercent"], DEFAULT_TAX_PERCENT),
    discountPercent: numberOption(options["discountPercent"], DEFAULT_DISCOUNT_PERCENT),
    notes: options["notes"] ?? DEFAULT_NOTES,
  }),
})
