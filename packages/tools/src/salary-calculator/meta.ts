import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "salary-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    mode: F.choice("Convert from", "hourly", [
      ["hourly", "Hourly rate"],
      ["annual", "Annual salary"],
    ]),
    hourlyRate: F.number("Hourly rate", 30, {
      min: 0,
      step: 0.01,
      prefix: "$",
      unit: "/h",
      hint: "Used when converting from an hourly rate.",
      visibleWhen: { field: "mode", is: ["hourly"] },
    }),
    annualSalary: F.number("Annual salary", 62_400, {
      min: 0,
      step: 100,
      prefix: "$",
      unit: "/year",
      hint: "Used when converting from an annual salary.",
      visibleWhen: { field: "mode", is: ["annual"] },
    }),
    hoursPerWeek: F.number("Hours per week", 40, {
      min: 1,
      max: 168,
      step: 0.5,
    }),
    weeksPerYear: F.number("Weeks per year", 52, {
      min: 1,
      max: 53,
      step: 1,
      hint: "Use your paid weeks, after unpaid leave.",
    }),
  },
  presets: [
    {
      slug: "salary-calculator",
      name: "Salary Calculator",
      description:
        "Convert an hourly rate to annual pay and back, with weekly and monthly amounts before deductions.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: [
        "salary calculator",
        "hourly to salary",
        "annual salary",
        "pay converter",
        "weekly pay",
      ],
      legacySlugs: ["salary-converter"],
      copy: {
        example: "$30/hour × 40 h/week × 52 weeks → $62,400.00 a year",
        howTo: [
          "Choose whether you know the hourly rate or the annual salary",
          "Enter the paid hours per week and weeks per year",
          "Read the hourly, weekly, monthly and annual amounts",
        ],
        faq: [
          {
            q: "Does this include taxes or benefits?",
            a: "No. Every figure is gross pay before income tax, benefits and other deductions. Use your own net rate if you want a take-home estimate.",
          },
          {
            q: "Why do paid weeks matter?",
            a: "Unpaid leave, seasonal work and contract gaps reduce the weeks you are actually paid. Changing weeks per year changes the annual figure without changing the hourly rate.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: options["mode"] === "annual" ? "annual" : "hourly",
    hourlyRate: numberOption(options["hourlyRate"], 30),
    annualSalary: numberOption(options["annualSalary"], 62_400),
    hoursPerWeek: numberOption(options["hoursPerWeek"], 40),
    weeksPerYear: numberOption(options["weeksPerYear"], 52),
  }),
})
