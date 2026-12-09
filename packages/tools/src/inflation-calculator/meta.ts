import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "inflation-calculator",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    mode: F.choice("Method", "rate", [
      ["rate", "Average annual rate"],
      ["cpi", "Two CPI values"],
    ]),
    amount: F.number("Amount", 100, {
      min: 0,
      max: 1_000_000_000_000,
      step: 1,
      hint: "The amount in today's money, or the starting amount for the CPI comparison.",
    }),
    rate: F.number("Average inflation", 3, {
      min: -99,
      max: 1000,
      step: 0.1,
      unit: "% a year",
      visibleWhen: { field: "mode", is: ["rate"] },
    }),
    years: F.number("Years", 10, {
      min: 0,
      max: 200,
      step: 1,
      unit: "years",
      visibleWhen: { field: "mode", is: ["rate"] },
    }),
    startCpi: F.number("Starting CPI", 260, {
      min: 0.000001,
      max: 1_000_000,
      step: 0.1,
      hint: "The consumer price index at the earlier date.",
      visibleWhen: { field: "mode", is: ["cpi"] },
    }),
    endCpi: F.number("Ending CPI", 310, {
      min: 0.000001,
      max: 1_000_000,
      step: 0.1,
      hint: "The consumer price index at the later date.",
      visibleWhen: { field: "mode", is: ["cpi"] },
    }),
    currency: F.choice(
      "Currency",
      "USD",
      [
        ["USD", "US dollar"],
        ["EUR", "Euro"],
        ["GBP", "British pound"],
        ["INR", "Indian rupee"],
      ],
      { control: "select" },
    ),
  },
  presets: [
    {
      slug: "inflation-calculator",
      name: "Inflation Calculator",
      description:
        "See what an amount becomes after inflation, or compare two CPI values, with the purchasing power at each date.",
      category: "utilities",
      keywords: [
        "inflation calculator",
        "purchasing power",
        "cpi calculator",
        "cost of living",
        "future price",
      ],
      copy: {
        example: "$100 at 3% a year for 10 years → $134.39 future cost, or $74.41 in today's money",
        howTo: [
          "Choose an average rate or two CPI values",
          "Enter the amount and the years, or the two index values",
          "Read the future cost first, then the purchasing power and total inflation",
        ],
        faq: [
          {
            q: "What does purchasing power mean here?",
            a: "It is the amount of money at the later date that buys what the starting amount buys today. With 3% inflation for ten years, $100 today is worth about $74.41 in future money.",
          },
          {
            q: "Where do the CPI values come from?",
            a: "You enter them. The page does not fetch a statistics service, so it works offline and stays deterministic. Use index values from the same series and base year.",
          },
          {
            q: "Can the rate be negative?",
            a: "Yes, deflation is allowed down to just above −100% a year. The same formula then lowers prices and raises the purchasing power of the starting amount.",
          },
        ],
      },
    },
  ],
})
