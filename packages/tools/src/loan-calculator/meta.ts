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
    {
      slug: "emi-calculator",
      name: "EMI Calculator",
      description:
        "Work out the equated monthly instalment for a loan, plus the total interest and payoff date.",
      category: "utilities",
      keywords: ["emi calculator", "equated monthly instalment", "loan emi", "monthly instalment"],
      copy: {
        example: "300,000 at 6% for 30 years → an EMI of $1,798.65",
        howTo: [
          "Enter the loan amount, annual interest rate and term",
          "Add any extra monthly payment if you plan to prepay",
          "Read the EMI, total interest and payoff time",
        ],
        faq: [
          {
            q: "Is EMI the same as the monthly payment?",
            a: "Yes. EMI stands for equated monthly instalment: one fixed principal-and-interest payment for the whole term at a fixed rate.",
          },
          {
            q: "Does the EMI include taxes or insurance?",
            a: "No. It covers principal and interest only. Add property tax, insurance or fees separately when you compare offers.",
          },
        ],
      },
    },
    {
      slug: "mortgage-calculator",
      name: "Mortgage Calculator",
      description:
        "Estimate a fixed-rate mortgage payment, total interest and the effect of extra monthly principal.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: [
        "mortgage calculator",
        "home loan payment",
        "mortgage interest",
        "house payment",
        "extra payment",
      ],
      copy: {
        example: "300,000 at 6% for 30 years → $1,798.65 a month before escrow",
        howTo: [
          "Enter the mortgage amount, rate and term",
          "Try an extra monthly payment to see the earlier payoff",
          "Read the payment, interest and amortization schedule",
        ],
        faq: [
          {
            q: "Does this include escrow?",
            a: "No. Property tax, homeowners insurance and mortgage insurance are separate. Add them to the monthly payment when comparing a real offer.",
          },
          {
            q: "How much does an extra payment help?",
            a: "Every extra dollar reduces principal immediately. The result shows the interest saved and the shorter payoff, but the effect depends on the rate and how early the payments start.",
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
