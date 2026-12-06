import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DATE = "2026-12-04"
const DEFAULT_PAYER = "Jordan Lee"
const DEFAULT_AMOUNT = 250
const DEFAULT_METHOD = "card"
const DEFAULT_NOTE = "Payment in full for December."

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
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

const isMethod = (
  value: string | undefined,
): value is "card" | "cash" | "bank transfer" | "check" | "other" =>
  value === "card" ||
  value === "cash" ||
  value === "bank transfer" ||
  value === "check" ||
  value === "other"

/**
 * Replaces the frozen Receipt Pad page. The reference number and PDF name keep
 * the old UTC payment-date derivation, and the PDF is rendered only when its
 * action is pressed.
 */
export const meta = defineMeta({
  id: "receipt-generator",
  kind: "compute",
  layout: "form",
  icon: "receipt",
  output: "text",
  fields: {
    payer: F.text("Received from", DEFAULT_PAYER),
    amount: F.number("Amount paid", DEFAULT_AMOUNT, {
      min: 0.01,
      step: 0.01,
      prefix: "$",
    }),
    date: F.date("Payment date", DEFAULT_DATE, { hint: "Use YYYY-MM-DD." }),
    method: F.choice(
      "Payment method",
      DEFAULT_METHOD,
      [
        ["card", "Card"],
        ["cash", "Cash"],
        ["bank transfer", "Bank transfer"],
        ["check", "Check"],
        ["other", "Other"],
      ],
      { control: "segmented" },
    ),
    note: F.text("Note", DEFAULT_NOTE, { multiline: true }),
  },
  presets: [
    {
      slug: "receipt-generator",
      name: "Receipt Generator",
      description: "Payment receipts as printable PDFs.",
      category: "business",
      keywords: ["receipt", "receipt generator", "payment receipt", "proof of payment", "pdf"],
      legacySlugs: [],
      copy: {
        example: "Paid 250 on 2026-12-04 → receipt.pdf",
        howTo: [
          "Enter who paid, the amount and the payment date",
          "Choose the payment method and add an optional note",
          "Download the finished PDF receipt",
        ],
        faq: [
          {
            q: "Can I add a logo?",
            a: "Not yet. The receipt is print-ready as-is; add your own letterhead in a document editor after exporting the PDF.",
          },
          {
            q: "Where does the receipt number come from?",
            a: "The reference is built from the payment date in the form RCT-YYYYMMDD, matching the frozen receipt page.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    payer: options["payer"] ?? DEFAULT_PAYER,
    amount: numberOption(options["amount"], DEFAULT_AMOUNT),
    date: dateOption(options["date"]),
    method: isMethod(options["method"]) ? options["method"] : DEFAULT_METHOD,
    note: options["note"] ?? DEFAULT_NOTE,
  }),
})
