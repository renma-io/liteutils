import { F, defineMeta } from "@liteutils/toolkit"

const CURRENCY_OPTIONS = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["INR", "Indian rupee"],
] as const

export const meta = defineMeta({
  id: "commission-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    saleAmount: F.number("Sale amount", 5000, {
      min: 0,
      max: 1_000_000_000_000,
      step: 0.01,
    }),
    commissionRate: F.number("Commission rate", 5, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
    }),
    agentSplit: F.number("Agent split", 100, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
      hint: "Share of the commission the agent keeps. The rest stays with the brokerage.",
    }),
    currency: F.choice("Currency", "USD", CURRENCY_OPTIONS, { control: "select" }),
  },
  presets: [
    {
      slug: "commission-calculator",
      name: "Commission Calculator",
      description:
        "Work out gross commission, the agent split and the brokerage share from a sale.",
      category: "business",
      keywords: [
        "commission calculator",
        "sales commission",
        "agent split",
        "brokerage share",
        "commission rate",
      ],
      copy: {
        example: "$5,000 sale at 5% → $250.00 commission; 60% split → $150.00 agent share",
        howTo: [
          "Enter the sale amount and the commission rate",
          "Set the agent's share of the commission",
          "Read the gross commission first, then the agent and brokerage shares",
        ],
        faq: [
          {
            q: "Is tax or payroll deducted?",
            a: "No. The page shows the split before income tax, sales tax, fees, draw and other deductions. It is a planning calculation, not payroll, tax or legal advice.",
          },
          {
            q: "What does the agent split mean?",
            a: "The agent keeps the chosen share of the gross commission and the brokerage keeps the rest. A 100% split means the agent keeps the whole commission; a 0% split means the brokerage keeps it all.",
          },
          {
            q: "Does a real agreement use one flat rate?",
            a: "Not always. Tiers, caps, bonuses, draw and different rates for different products are common. This page uses the single rate and split you enter, so check the agreement before relying on the figure.",
          },
          {
            q: "How is money rounded?",
            a: "Commission and shares use the selected currency's standard minor units, with the calculation based on the exact sale amount and percentages you enter.",
          },
        ],
      },
    },
  ],
})
