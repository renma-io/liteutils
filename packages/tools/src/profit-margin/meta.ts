import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "profit-margin",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    cost: F.number("Cost", 60, {
      min: 0,
      step: 0.01,
      prefix: "$",
    }),
    price: F.number("Selling price", 100, {
      min: 0.01,
      step: 0.01,
      prefix: "$",
    }),
  },
  presets: [
    {
      slug: "profit-margin",
      name: "Profit Margin Calculator",
      description:
        "Find profit, margin and markup from a cost and selling price, including the zero-cost markup case.",
      category: "business",
      keywords: [
        "profit margin",
        "margin calculator",
        "markup calculator",
        "selling price",
        "gross profit",
      ],
      legacySlugs: [],
      copy: {
        example: "Cost $60, sell for $100 → $40.00 profit, 40.00% margin, 66.67% markup",
        howTo: [
          "Enter what the item costs you",
          "Enter the price you sell it for",
          "Read the profit, margin and markup",
        ],
        faq: [
          {
            q: "What is the difference between margin and markup?",
            a: "Margin is profit divided by the selling price. Markup is profit divided by the cost. The same $40 profit is a 40% margin on a $100 price but a 66.67% markup on a $60 cost.",
          },
          {
            q: "What happens when the cost is zero?",
            a: "Markup would divide by zero, so it is reported as not available. Margin still works because it divides by the selling price.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    cost: numberOption(options["cost"], 60),
    price: numberOption(options["price"], 100),
  }),
})
