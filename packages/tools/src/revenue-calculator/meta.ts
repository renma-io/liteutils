import { F, defineMeta } from "@liteutils/toolkit"

const CURRENCY_OPTIONS = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["INR", "Indian rupee"],
] as const

export const meta = defineMeta({
  id: "revenue-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    unitsSold: F.number("Units sold", 250, {
      min: 0,
      max: 1_000_000_000,
      step: 1,
      hint: "Whole units sold in the period. Put returns in refunds.",
    }),
    pricePerUnit: F.number("Price per unit", 40, {
      min: 0,
      max: 1_000_000_000,
      step: 0.01,
    }),
    refunds: F.number("Refunds and credits", 0, {
      min: 0,
      max: 1_000_000_000_000,
      step: 0.01,
      hint: "Money subtracted from gross revenue.",
    }),
    currency: F.choice("Currency", "USD", CURRENCY_OPTIONS, { control: "select" }),
  },
  presets: [
    {
      slug: "revenue-calculator",
      name: "Revenue Calculator",
      description: "Find gross and net revenue from units sold, price per unit and refunds.",
      category: "business",
      keywords: ["revenue calculator", "gross revenue", "net revenue", "sales revenue", "refunds"],
      copy: {
        example: "250 units at $40 → $10,000.00 gross; $500 refunds → $9,500.00 net",
        howTo: [
          "Enter the whole units sold and the price per unit",
          "Enter refunds and credits for the same period",
          "Read net revenue first, then the gross figure and average per unit",
        ],
        faq: [
          {
            q: "Is revenue the same as profit?",
            a: "No. Revenue is money from sales before costs. It does not subtract the cost of goods, shipping, payment fees or tax, so a revenue figure is not a profit figure.",
          },
          {
            q: "Can refunds be higher than gross revenue?",
            a: "Yes in a period where older sales are refunded. The page shows a negative net revenue rather than hiding it or clamping it to zero.",
          },
          {
            q: "Should returned units be left out of units sold?",
            a: "Enter the units you actually sold and put returns in the refunds field. Adjusting both the unit count and the refund amount can count the same return twice.",
          },
          {
            q: "How is money rounded?",
            a: "Gross and net revenue use the selected currency's standard minor units. The calculation uses the exact unit price and refund amount you enter.",
          },
        ],
      },
    },
  ],
})
