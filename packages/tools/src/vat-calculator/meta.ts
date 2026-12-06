import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "vat-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    amount: F.number("Amount", 100, {
      min: 0,
      step: 0.01,
      prefix: "$",
    }),
    rate: F.number("Tax rate", 20, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
    }),
    mode: F.choice("Direction", "add", [
      ["add", "Add tax (net to gross)"],
      ["remove", "Remove tax (gross to net)"],
    ]),
  },
  presets: [
    {
      slug: "vat-calculator",
      name: "VAT / GST / Sales Tax Calculator",
      description:
        "Add or remove VAT, GST or sales tax from an amount and see the net, tax and gross totals.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: [
        "vat calculator",
        "gst calculator",
        "sales tax calculator",
        "add tax",
        "remove tax",
      ],
      legacySlugs: [],
      copy: {
        example: "Add 20% to $100 → $20.00 tax, $120.00 gross",
        howTo: [
          "Enter the amount and the tax rate",
          "Choose whether the amount is net or tax-inclusive",
          "Read the tax, net and gross totals",
        ],
        faq: [
          {
            q: "Should I add or remove tax?",
            a: "Add tax when your amount is the net price before tax. Remove tax when the amount already includes tax and you need the net price and the tax portion.",
          },
          {
            q: "Why is the removed tax not simply rate percent of the gross?",
            a: "A tax-inclusive amount is 100% plus the rate. Removing tax divides by 1 + rate, so a 20% tax on a $120 gross is $20, not $24.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    amount: numberOption(options["amount"], 100),
    rate: numberOption(options["rate"], 20),
    mode: options["mode"] === "remove" ? "remove" : "add",
  }),
})
