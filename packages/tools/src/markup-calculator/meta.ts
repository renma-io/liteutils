import { F, defineMeta } from "@liteutils/toolkit"

const CURRENCY_OPTIONS = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["INR", "Indian rupee"],
] as const

export const meta = defineMeta({
  id: "markup-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    cost: F.number("Cost", 60, {
      min: 0,
      max: 1_000_000_000_000,
      step: 0.01,
    }),
    markupPercent: F.number("Markup", 50, {
      min: 0,
      max: 100_000,
      step: 0.1,
      unit: "%",
      hint: "Profit as a share of the cost, not of the selling price.",
    }),
    currency: F.choice("Currency", "USD", CURRENCY_OPTIONS, { control: "select" }),
  },
  presets: [
    {
      slug: "markup-calculator",
      name: "Markup Calculator",
      description: "Turn a cost and markup percentage into a selling price, profit and margin.",
      category: "business",
      keywords: [
        "markup calculator",
        "selling price calculator",
        "markup percentage",
        "cost plus pricing",
        "profit margin",
      ],
      copy: {
        example: "Cost $60 + 50% markup → $90.00 price, $30.00 profit and 33.33% margin",
        howTo: [
          "Enter what the item costs you",
          "Enter the markup percentage you want to add",
          "Read the selling price first, then the profit and margin",
        ],
        faq: [
          {
            q: "What is the difference between markup and margin?",
            a: "Markup is profit divided by cost. Margin is profit divided by price. A 50% markup on a $60 cost gives a $90 price, which is a 33.33% margin, not a 50% margin.",
          },
          {
            q: "Why is margin unavailable at zero cost?",
            a: "At zero cost the selling price is also zero, so margin would divide by zero. The page shows n/a instead of NaN and still reports the price and profit.",
          },
          {
            q: "Does this include tax or fees?",
            a: "No. It uses the cost and markup you enter, before sales tax, payment fees, shipping subsidies and other costs. Treat it as a pricing aid, not accounting advice.",
          },
          {
            q: "How is money rounded?",
            a: "The cost, profit and selling price use the selected currency's standard minor units. Percentages use up to four decimal places.",
          },
        ],
      },
    },
  ],
})
