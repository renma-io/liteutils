import { F, defineMeta } from "@liteutils/toolkit"

const MODES = ["of", "what", "change", "reverse"] as const
type Mode = (typeof MODES)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const modeOf = (value: string | undefined): Mode => MODES.find((mode) => mode === value) ?? "of"

export const meta = defineMeta({
  id: "percentage-calculator",
  kind: "compute",
  layout: "form",
  icon: "calculator",
  output: "text",
  fields: {
    mode: F.choice("Mode", "of", [
      ["of", "Percent of a number"],
      ["what", "What percent"],
      ["change", "Percent change"],
      ["reverse", "Reverse percent"],
    ]),
    percent: F.number("Percent", 20, {
      step: 0.1,
      unit: "%",
      visibleWhen: { field: "mode", is: ["of", "what", "reverse"] },
    }),
    value: F.number("Value", 250, {
      step: 1,
      visibleWhen: { field: "mode", is: ["of", "what", "reverse"] },
    }),
    from: F.number("From", 80, {
      step: 1,
      hint: "Used for percent change.",
      visibleWhen: { field: "mode", is: ["change"] },
    }),
    to: F.number("To", 100, {
      step: 1,
      hint: "Used for percent change.",
      visibleWhen: { field: "mode", is: ["change"] },
    }),
  },
  presets: [
    {
      slug: "percentage-calculator",
      name: "Percentage Calculator",
      description:
        "Find a percent of a number, what percent one value is, a reverse percentage or a percent change.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: [
        "percentage calculator",
        "percent of",
        "percent change",
        "reverse percentage",
        "percentage increase",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "20% of 250 = 50 · 20 is 8% of 250 · 80 → 100 is a 25% increase",
        howTo: [
          "Choose the percentage question you are answering",
          "Enter the percent and value, or the from and to values for a change",
          "Read the result with the formula used",
        ],
        faq: [
          {
            q: "What is the difference between percent change and reverse percent?",
            a: "Percent change compares a new value with an old one. Reverse percent finds the whole when you already know a part and its percentage.",
          },
          {
            q: "Why does percent change use the absolute starting value?",
            a: "The sign of the starting value should not flip the direction of the change. The result is positive for an increase and negative for a decrease.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: modeOf(options["mode"]),
    percent: numberOption(options["percent"], 20),
    value: numberOption(options["value"], 250),
    from: numberOption(options["from"], 80),
    to: numberOption(options["to"], 100),
  }),
})
