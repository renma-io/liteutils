import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "cagr-calculator",
  kind: "compute",
  layout: "form",
  icon: "trending-up",
  output: "text",
  fields: {
    mode: F.choice("Question", "cagr", [
      ["cagr", "Average growth per year"],
      ["doubling", "Years to double"],
    ]),
    start: F.number("Starting value", 10_000, {
      min: 0.000001,
      max: 1_000_000_000_000,
      step: 100,
      hint: "Any positive measure: money, users, revenue or units.",
      visibleWhen: { field: "mode", is: ["cagr"] },
    }),
    end: F.number("Ending value", 20_000, {
      min: 0.000001,
      max: 1_000_000_000_000_000,
      step: 100,
      visibleWhen: { field: "mode", is: ["cagr"] },
    }),
    years: F.number("Years", 5, {
      min: 0.01,
      max: 1000,
      step: 0.1,
      unit: "years",
      visibleWhen: { field: "mode", is: ["cagr"] },
    }),
    rate: F.number("Annual growth rate", 8, {
      min: 0.01,
      max: 1000,
      step: 0.1,
      unit: "%",
      hint: "A positive compound rate. The rule of 72 estimates the doubling time.",
      visibleWhen: { field: "mode", is: ["doubling"] },
    }),
  },
  presets: [
    {
      slug: "cagr-calculator",
      name: "CAGR Calculator",
      description:
        "Find the compound annual growth rate between a starting and ending value over any number of years.",
      category: "utilities",
      keywords: [
        "cagr calculator",
        "compound annual growth rate",
        "average growth rate",
        "investment growth",
        "annualized return",
      ],
      locked: { mode: "cagr" },
      copy: {
        example: "10,000 → 20,000 over 5 years → 14.87% a year",
        howTo: [
          "Enter the starting and ending values",
          "Enter the number of years between them",
          "Read the annual rate and the value at each year",
        ],
        faq: [
          {
            q: "Is CAGR the same as an average yearly return?",
            a: "No. CAGR is the single compound rate that turns the starting value into the ending value. A simple average of yearly returns ignores compounding and can give a different number.",
          },
          {
            q: "Can the values be negative?",
            a: "No. Growth from a zero or negative starting value has no finite annual rate, so the calculator asks for positive values instead of returning a misleading answer.",
          },
          {
            q: "Does it include deposits or withdrawals?",
            a: "No. It measures one starting value growing to one ending value. Use a compound-interest calculator when money is added along the way.",
          },
        ],
      },
    },
    {
      slug: "rule-of-72",
      name: "Rule of 72",
      description:
        "Estimate how many years an investment needs to double at a given annual return, and compare it with the exact time.",
      category: "utilities",
      keywords: [
        "rule of 72",
        "doubling time",
        "years to double",
        "compound growth estimate",
        "72 rule",
      ],
      locked: { mode: "doubling" },
      defaults: { rate: 8 },
      copy: {
        example: "At 8% a year, 72 ÷ 8 ≈ 9 years; the exact answer is 9.01 years",
        howTo: [
          "Enter the annual compound growth rate",
          "Read the rule-of-72 estimate first",
          "Compare it with the exact doubling time and nearby rates",
        ],
        faq: [
          {
            q: "Where does the number 72 come from?",
            a: "72 is a convenient approximation: for rates around 6% to 10%, 72 divided by the percentage rate is close to the true doubling time. It is a mental shortcut, not a law.",
          },
          {
            q: "Why is the exact answer slightly different?",
            a: "Doubling time is ln(2) ÷ ln(1 + r), where r is the rate as a decimal. The rule of 72 trades a little accuracy for a calculation you can do in your head.",
          },
          {
            q: "What about a 0% or negative return?",
            a: "A value that does not grow never doubles. The calculator returns a notice rather than an infinite or negative number of years.",
          },
        ],
      },
    },
  ],
})
