import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "roi-calculator",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    initial: F.number("Initial investment", 1000, {
      min: 0.01,
      step: 100,
      prefix: "$",
    }),
    final: F.number("Final value", 1500, {
      min: 0,
      step: 100,
      prefix: "$",
    }),
    years: F.number("Holding period", 3, {
      min: 0.1,
      max: 100,
      step: 0.5,
      unit: "years",
    }),
  },
  presets: [
    {
      slug: "roi-calculator",
      name: "ROI Calculator",
      description:
        "Calculate return on investment and annualized return from an initial value, final value and holding period.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: [
        "roi calculator",
        "return on investment",
        "annualized return",
        "investment gain",
        "holding period",
      ],
      legacySlugs: [],
      copy: {
        example: "Invest 1,000, end at 1,500 after 3 years → 50.00% ROI, 14.47% a year",
        howTo: [
          "Enter what you invested and what it is worth now",
          "Set the holding period in years",
          "Read the total return and the annualized return",
        ],
        faq: [
          {
            q: "What is annualized ROI?",
            a: "It is the steady yearly rate that would turn the initial value into the final value over the holding period. It assumes compounding and is not a promise of future returns.",
          },
          {
            q: "Does this account for inflation, fees or taxes?",
            a: "No. Use after-fee and after-tax values if you want the real return, or adjust both values for inflation to see the return in today's money.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    initial: numberOption(options["initial"], 1000),
    final: numberOption(options["final"], 1500),
    years: numberOption(options["years"], 3),
  }),
})
