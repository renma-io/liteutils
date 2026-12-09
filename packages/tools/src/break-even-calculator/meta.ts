import { F, defineMeta } from "@liteutils/toolkit"

const CURRENCY_OPTIONS = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["INR", "Indian rupee"],
] as const

export const meta = defineMeta({
  id: "break-even-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    fixedCosts: F.number("Fixed costs", 10000, {
      min: 0,
      max: 1_000_000_000_000,
      step: 100,
      hint: "Rent, salaries and other costs that do not change with volume.",
    }),
    variableCost: F.number("Variable cost per unit", 20, {
      min: 0,
      max: 1_000_000_000,
      step: 0.01,
      hint: "Materials, packaging and fees for one unit.",
    }),
    price: F.number("Price per unit", 50, {
      min: 0,
      max: 1_000_000_000,
      step: 0.01,
    }),
    currency: F.choice("Currency", "USD", CURRENCY_OPTIONS, { control: "select" }),
  },
  presets: [
    {
      slug: "break-even-calculator",
      name: "Break-even Calculator",
      description:
        "Find the units and revenue needed to cover fixed and variable costs, with a volume table.",
      category: "business",
      keywords: [
        "break-even calculator",
        "break even point",
        "contribution margin",
        "fixed costs",
        "units to break even",
      ],
      copy: {
        example: "Fixed $10,000, variable $20, price $50 → 334 units and $16,666.67 revenue",
        howTo: [
          "Enter the fixed costs that do not change with volume",
          "Enter the variable cost and selling price for one unit",
          "Read the break-even units first, then compare the volume table",
        ],
        faq: [
          {
            q: "Why are the units rounded up?",
            a: "The exact break-even quantity can be a fraction, but a shop sells whole units. The page shows the exact figure in the stats and rounds the practical unit count up. The revenue figure uses the exact quantity, so the rounded unit count can earn a small profit.",
          },
          {
            q: "Does this include tax or financing?",
            a: "No. It uses the costs and price you enter, before tax, interest, owner drawings and one-off costs. It is a planning calculation, not accounting or tax advice.",
          },
          {
            q: "What if the price equals the variable cost?",
            a: "Every unit then contributes nothing toward fixed costs, so no volume breaks even. The page returns a notice and asks for a price above the variable cost.",
          },
          {
            q: "How is money rounded?",
            a: "Money uses the selected currency's standard minor units. Percentages use up to four decimal places, and the unit count rounds up to the next whole unit.",
          },
        ],
      },
    },
  ],
})
