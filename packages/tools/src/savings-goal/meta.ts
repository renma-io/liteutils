import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "savings-goal",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    target: F.number("Savings target", 10_000, {
      min: 1,
      step: 100,
      prefix: "$",
    }),
    current: F.number("Already saved", 1000, {
      min: 0,
      step: 100,
      prefix: "$",
    }),
    annualRate: F.number("Annual rate", 4, {
      min: 0,
      step: 0.01,
      unit: "%",
      hint: "Compounded monthly. Use 0 for a simple savings plan.",
    }),
    years: F.number("Years to save", 5, {
      min: 0.1,
      max: 100,
      step: 0.5,
      unit: "years",
    }),
  },
  presets: [
    {
      slug: "savings-goal",
      name: "Savings Goal Calculator",
      description:
        "Find the monthly contribution needed to reach a savings target, with interest and a projected balance.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: [
        "savings goal",
        "monthly savings",
        "savings calculator",
        "compound interest",
        "savings target",
      ],
      legacySlugs: [],
      copy: {
        example: "Save 10,000 from 1,000 at 4% for 5 years → $132.42 a month",
        howTo: [
          "Enter the savings target and what you have already saved",
          "Set an annual rate and the number of years",
          "Read the required monthly contribution and the interest breakdown",
        ],
        faq: [
          {
            q: "Is the contribution added at the start or end of the month?",
            a: "At the end of each month, after that month's interest. The calculation uses monthly compounding and a steady contribution for the whole period.",
          },
          {
            q: "What if I have already saved enough?",
            a: "The monthly contribution becomes zero and the result shows the projected balance. Interest continues to compound on the balance already saved.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    target: numberOption(options["target"], 10_000),
    current: numberOption(options["current"], 1000),
    annualRate: numberOption(options["annualRate"], 4),
    years: numberOption(options["years"], 5),
  }),
})
