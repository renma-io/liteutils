import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "simple-interest",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    principal: F.number("Principal", 10_000, {
      min: 0,
      max: 1_000_000_000_000_000,
      step: 100,
      hint: "The starting amount.",
    }),
    rate: F.number("Annual rate", 5, {
      min: 0,
      max: 1000,
      step: 0.1,
      unit: "%",
    }),
    years: F.number("Time", 3, {
      min: 0,
      max: 200,
      step: 0.1,
      unit: "years",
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
      slug: "simple-interest",
      name: "Simple Interest",
      description:
        "Calculate simple interest and the final balance from a principal, annual rate and time, without compounding.",
      category: "utilities",
      keywords: [
        "simple interest calculator",
        "interest formula",
        "principal rate time",
        "loan interest",
        "i prt",
      ],
      copy: {
        example: "$10,000 at 5% for 3 years → $1,500 interest and a $11,500 balance",
        howTo: [
          "Enter the principal, annual rate and time",
          "Read the interest first, then the total balance",
          "Check the yearly table to see how the interest adds up",
        ],
        faq: [
          {
            q: "How is simple interest different from compound interest?",
            a: "Simple interest is charged only on the original principal, so the same amount is added each year. Compound interest also charges interest on previously earned interest, so it grows faster.",
          },
          {
            q: "Can the time be a fraction of a year?",
            a: "Yes. The formula uses the exact time in years, so 18 months is 1.5 years. The table adds the final partial year as its own row.",
          },
          {
            q: "What does the rate mean?",
            a: "The annual rate is a percentage of the principal for one year. A 5% rate on $10,000 earns $500 a year before any compounding or fees.",
          },
        ],
      },
    },
  ],
})
