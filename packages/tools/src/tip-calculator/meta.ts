import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

/**
 * One tip calculation for both inventory rows. The split page starts with a
 * larger bill and four people; the controls and the maths are identical.
 */
export const meta = defineMeta({
  id: "tip-calculator",
  kind: "compute",
  layout: "form",
  icon: "banknote",
  output: "text",
  fields: {
    bill: F.number("Bill", 50, {
      min: 0,
      max: 1_000_000,
      step: 0.01,
      prefix: "$",
      hint: "The pre-tip total, including tax when tax is on the bill.",
    }),
    tipPercent: F.number("Tip", 18, {
      min: 0,
      max: 100,
      step: 0.5,
      unit: "%",
      control: "slider",
      hint: "Common rates are 15% for counter service and 18–20% for table service.",
    }),
    people: F.number("Split between", 1, {
      min: 1,
      max: 100,
      step: 1,
      unit: "people",
    }),
    roundUp: F.toggle("Round the total up", false, {
      hint: "Rounds the bill plus tip up to the next whole dollar before splitting.",
    }),
  },
  presets: [
    {
      slug: "tip-calculator",
      name: "Tip Calculator",
      description:
        "Work out a tip from the bill and percentage, see the total and compare the usual service rates.",
      category: "utilities",
      keywords: ["tip calculator", "calculate tip", "gratuity", "restaurant tip", "tip percentage"],
      defaults: { bill: 50, tipPercent: 18, people: 1, roundUp: false },
      copy: {
        example: "$50 bill at 18% → $9.00 tip and $59.00 total",
        howTo: [
          "Enter the bill before the tip",
          "Set the tip percentage with the slider or type it",
          "Read the tip and total, or compare another rate in the table",
        ],
        faq: [
          {
            q: "Should I tip on the tax?",
            a: "That is a local custom rather than a rule. Enter the subtotal if you prefer to tip on food and drink only, or the full bill when the tax should be included. The calculator uses exactly the number you enter.",
          },
          {
            q: "How is the rounded total calculated?",
            a: "Rounding applies to the bill plus tip, not to the tip alone. The difference is added to the tip, so the displayed tip and total always add up. Splitting then divides the rounded total.",
          },
        ],
      },
    },
    {
      slug: "split-bill",
      name: "Split Bill Calculator",
      description:
        "Split a bill and tip between any number of people, with an optional round-up and a rate comparison.",
      category: "utilities",
      keywords: [
        "split bill calculator",
        "split the bill",
        "shared bill tip",
        "divide restaurant bill",
        "group dinner",
      ],
      defaults: { bill: 120, tipPercent: 18, people: 4, roundUp: false },
      copy: {
        example: "$120 bill at 18% for 4 people → $141.60 total, $35.40 each",
        howTo: [
          "Enter the total bill and the tip percentage",
          "Set how many people are sharing",
          "Read the per-person amount; round up when cash is easier",
        ],
        faq: [
          {
            q: "Does everyone pay the same?",
            a: "Yes. The calculator divides the bill and tip evenly. For unequal shares, split the bill by each person's items first, then enter that person's subtotal as a separate bill.",
          },
          {
            q: "Why does the per-person amount not add up exactly?",
            a: "Currency has cents. The total is shown exactly, but a repeating division can leave a fraction of a cent. Decide whether one person covers the extra cent or round the group total up before dividing.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    bill: numberOption(options["bill"], 50),
    tipPercent: Math.min(100, Math.max(0, numberOption(options["tip"], 18))),
    people: Math.min(100, Math.max(1, Math.round(numberOption(options["people"], 1)))),
    roundUp: booleanOption(options["roundUp"], false),
  }),
})
