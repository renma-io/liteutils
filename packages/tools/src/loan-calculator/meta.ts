import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "loan-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    principal: F.number("Loan amount", 300_000, { min: 1, step: 1000, prefix: "$" }),
    annualRate: F.number("Interest rate", 6, { min: 0, step: 0.01, unit: "%" }),
    years: F.number("Term", 30, { min: 0.1, max: 100, step: 0.5, unit: "years" }),
    extraPayment: F.number("Extra monthly payment", 0, {
      min: 0,
      step: 10,
      prefix: "$",
      hint: "Optional. Every extra dollar goes straight to principal.",
    }),
  },
  presets: [
    {
      slug: "loan-calculator",
      name: "Loan Calculator",
      description:
        "See the monthly payment, total interest, payoff time and amortization for a fixed-rate loan.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: ["loan calculator", "monthly payment", "amortization", "interest", "mortgage"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "300,000 at 6% for 30 years → $1,798.65 a month",
        howTo: [
          "Enter the loan amount, annual rate and term in years",
          "Add an optional extra monthly payment to see the earlier payoff",
          "Read the monthly payment, interest and amortization table",
        ],
        faq: [
          {
            q: "How do extra payments help?",
            a: "Every extra dollar reduces the principal immediately, so less interest accrues. The result shows the months saved and the interest avoided.",
          },
          {
            q: "Does this include taxes, insurance or fees?",
            a: "No. It is a fixed-rate principal-and-interest estimate. Add escrow costs separately if you are comparing a mortgage.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    principal: numberOption(options["principal"], 300_000),
    annualRate: numberOption(options["annualRate"], 6),
    years: numberOption(options["years"], 30),
    extraPayment: numberOption(options["extraPayment"], 0),
  }),
})
