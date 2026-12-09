import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "freelance-rate-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    income: F.number("Take-home income", 100_000, {
      min: 0,
      max: 1_000_000_000,
      step: 1000,
      hint: "What you want to keep for yourself in a year, before personal tax.",
    }),
    expenses: F.number("Business expenses", 10_000, {
      min: 0,
      max: 100_000_000,
      step: 500,
      hint: "Software, insurance, equipment, accounting and other yearly costs.",
    }),
    taxRate: F.number("Tax set-aside", 25, {
      min: 0,
      max: 99,
      step: 0.1,
      unit: "%",
      hint: "The share of revenue you reserve for tax. It must stay below 100%.",
    }),
    hoursPerWeek: F.number("Billable hours a week", 25, {
      min: 0.1,
      max: 168,
      step: 0.5,
      unit: "h",
    }),
    weeksPerYear: F.number("Billable weeks a year", 46, {
      min: 1,
      max: 52,
      step: 1,
      unit: "weeks",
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
      slug: "freelance-rate-calculator",
      name: "Freelance Rate Calculator",
      description:
        "Turn a target income, business costs and billable hours into an hourly, daily and weekly freelance rate.",
      category: "utilities",
      keywords: [
        "freelance rate calculator",
        "hourly rate calculator",
        "consulting rate",
        "day rate",
        "billable hours",
      ],
      copy: {
        example: "$100k income, $10k costs, 25 billable hours for 46 weeks → $127.54 an hour",
        howTo: [
          "Enter the income you want to take home and your yearly business costs",
          "Set the tax share and the hours you can actually bill",
          "Read the hourly rate first, then compare the day, week and month figures",
        ],
        faq: [
          {
            q: "Why is the hourly rate based on billable hours only?",
            a: "Admin, sales, learning and holiday time do not earn a fee. Using realistic billable hours keeps the rate honest instead of spreading the target across a full 40-hour week.",
          },
          {
            q: "Does the tax set-aside include income tax and self-employment tax?",
            a: "It is one combined reserve rate you choose. Check your local rules, because income tax, sales tax and social contributions are separate in many places.",
          },
          {
            q: "Should business expenses be included in revenue?",
            a: "Yes in this model: they are costs the business must cover before paying you. If an expense is already included in your income target, leave it out here to avoid counting it twice.",
          },
        ],
      },
    },
  ],
})
