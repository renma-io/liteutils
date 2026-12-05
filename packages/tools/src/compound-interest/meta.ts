import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "compound-interest",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    principal: F.number("Starting amount", 10_000, { min: 0, step: 100, prefix: "$" }),
    rate: F.number("Annual interest rate", 7, { min: -50, max: 100, step: 0.1, unit: "%" }),
    years: F.number("Time", 20, { min: 1, max: 100, step: 1, unit: "years" }),
    compounding: F.choice("Interest compounds", "monthly", [
      ["yearly", "Yearly"],
      ["quarterly", "Quarterly"],
      ["monthly", "Monthly"],
      ["daily", "Daily"],
    ]),
    deposit: F.number("Regular deposit", 200, { min: 0, step: 10, prefix: "$" }),
    depositEvery: F.choice("Deposit every", "month", [
      ["month", "Month"],
      ["year", "Year"],
    ]),
  },
  presets: [
    {
      slug: "compound-interest",
      name: "Compound Interest",
      description:
        "See savings grow year by year with regular deposits and any compounding schedule.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: ["compound interest", "savings", "investment growth", "future value", "apy"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "$10,000 at 7% for 20 years with $200 a month → about $144,600",
        faq: [
          {
            q: "Does this account for inflation?",
            a: "No. Enter a real (after-inflation) rate to see growth in today's money.",
          },
        ],
      },
    },
  ],
})
