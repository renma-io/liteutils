import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_DATE = "2026-12-04"
const DEFAULT_SLIP_NUMBER = "PS-104"
const DEFAULT_RECIPIENT = "Acme Warehouse"
const DEFAULT_SENDER = "Liteutils Studio"
const DEFAULT_NOTES = "Two parcels. Check the quantity before signing."

export const DEFAULT_ITEMS = [
  { description: "A4 notebooks", quantity: 24 },
  { description: "Gel pens", quantity: 60 },
  { description: "Shipping labels", quantity: 100 },
] as const

/**
 * A packing slip is quantities only: no prices, tax or totals. It reuses the
 * shared document renderer with the price columns hidden, so the HTML preview
 * and the PDF stay one implementation rather than two layouts.
 */
export const meta = defineMeta({
  id: "packing-slip",
  kind: "compute",
  layout: "form",
  icon: "receipt",
  output: "text",
  fields: {
    slipNumber: F.text("Slip number", DEFAULT_SLIP_NUMBER),
    date: F.date("Date", DEFAULT_DATE, { hint: "Use YYYY-MM-DD." }),
    recipient: F.text("Ship to", DEFAULT_RECIPIENT),
    sender: F.text("Ship from", DEFAULT_SENDER, {
      hint: "Optional. Leave blank to omit it from the slip.",
    }),
    items: F.list(
      "Items",
      {
        description: F.text("Description", ""),
        quantity: F.number("Qty", 1, { min: 1, step: 1, unit: "units" }),
      },
      DEFAULT_ITEMS,
      {
        itemLabel: "Item",
        min: 1,
        hint: "One row per packed item. Quantities are whole units.",
      },
    ),
    notes: F.text("Notes", DEFAULT_NOTES, { multiline: true }),
  },
  presets: [
    {
      slug: "packing-slip",
      name: "Packing Slip",
      description: "List the items and quantities in a parcel and print a clean packing slip PDF.",
      category: "business",
      keywords: ["packing slip", "packing list", "shipping list", "parcel contents", "warehouse"],
      copy: {
        example: "3 items and 184 units → packing-slip-ps-104.pdf",
        howTo: [
          "Enter the slip number, date and who receives the parcel",
          "List each item and its whole-unit quantity",
          "Download the PDF and place it in the parcel",
        ],
        faq: [
          {
            q: "Does a packing slip include prices?",
            a: "No. It lists what is in the parcel and how many of each item. Prices, tax and payment terms belong on the invoice, so this template hides the money columns.",
          },
          {
            q: "Is this a shipping contract or customs document?",
            a: "No. It is a printable template filled with your own values, not a carrier contract, customs declaration, proof of delivery or legal advice.",
          },
          {
            q: "Can I enter half a unit?",
            a: "No. Quantities must be whole numbers so the parcel count is unambiguous. Put weight, length or partial-roll notes in the item description instead.",
          },
        ],
      },
    },
  ],
})
