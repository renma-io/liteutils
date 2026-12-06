import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "tip-split",
  kind: "compute",
  layout: "form",
  icon: "receipt",
  output: "text",
  fields: {
    bill: F.number("Bill", 120, {
      min: 0,
      step: 1,
      prefix: "$",
    }),
    tipPercent: F.number("Tip", 18, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
    }),
    people: F.number("People", 4, {
      min: 1,
      max: 100,
      step: 1,
    }),
    taxPercent: F.number("Tax (optional)", 0, {
      min: 0,
      max: 100,
      step: 0.1,
      unit: "%",
    }),
  },
  presets: [
    {
      slug: "tip-split",
      name: "Bill Split",
      description:
        "Split a bill with tip and tax between any number of people, with the per-person total and tip per person.",
      category: "business",
      keywords: [
        "bill split",
        "tip calculator",
        "split the bill",
        "per person amount",
        "restaurant bill",
      ],
      legacySlugs: [],
      copy: {
        example: "$120 bill, 18% tip, 4 people → $35.40 each",
        howTo: [
          "Enter the bill before tax",
          "Add the tip percentage, tax and number of people",
          "Read each person's share and the tip per person",
        ],
        faq: [
          {
            q: "Is the tip calculated before or after tax?",
            a: "Before tax, on the bill itself. Tax is added to the total separately, so a 10% tax does not increase the tip.",
          },
          {
            q: "Can I split unevenly?",
            a: "This version splits the total evenly. For an uneven split, use the per-person figure as a guide and adjust the amounts between people.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    bill: numberOption(options["bill"], 120),
    tipPercent: numberOption(options["tipPercent"], 18),
    people: numberOption(options["people"], 4),
    taxPercent: numberOption(options["taxPercent"], 0),
  }),
})
