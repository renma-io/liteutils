import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "sip-calculator",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    monthly: F.number("Monthly investment", 5000, {
      min: 0,
      max: 1_000_000_000,
      step: 100,
      hint: "The amount added at the start of each month.",
    }),
    initial: F.number("Starting amount", 0, {
      min: 0,
      max: 1_000_000_000_000,
      step: 1000,
      hint: "Optional lump sum invested at the beginning.",
    }),
    rate: F.number("Expected return", 12, {
      min: -99,
      max: 100,
      step: 0.1,
      unit: "% a year",
      hint: "The annual return, divided into monthly compounding periods.",
    }),
    years: F.number("Time", 10, {
      min: 0,
      max: 100,
      step: 0.5,
      unit: "years",
    }),
    stepUp: F.number("Annual step-up", 0, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      hint: "Raise the monthly amount by this percentage at the start of each year.",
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
      slug: "sip-calculator",
      name: "SIP Calculator",
      description:
        "Project a monthly systematic investment with an optional starting lump sum, annual step-up and monthly compounding.",
      category: "utilities",
      keywords: [
        "sip calculator",
        "systematic investment plan",
        "monthly investment",
        "sip maturity",
        "step-up sip",
      ],
      copy: {
        example:
          "5,000 a month at 12% for 10 years → about 1,161,695, of which 600,000 is invested",
        howTo: [
          "Enter the monthly amount and any starting lump sum",
          "Set the expected annual return and the number of years",
          "Add a step-up if you plan to raise the monthly amount each year",
        ],
        faq: [
          {
            q: "When is each monthly investment added?",
            a: "At the start of the month, then the whole balance grows for that month. This is the common annuity-due convention. Adding at the end of the month would give a slightly smaller result.",
          },
          {
            q: "Is the return guaranteed?",
            a: "No. The rate is a steady assumption, not a promise. Real market returns vary, and a single average rate hides the order and size of gains and losses.",
          },
          {
            q: "How does the annual step-up work?",
            a: "At the start of each 12-month block, the monthly amount rises by the step-up percentage. A 10% step-up turns 1,000 a month into 1,100 in year two and 1,210 in year three.",
          },
        ],
      },
    },
  ],
})
