import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "serving-planner",
  kind: "compute",
  layout: "form",
  icon: "pot",
  output: "text",
  fields: {
    guests: F.number("Guests", 12, {
      min: 1,
      step: 1,
    }),
    sides: F.number("Sides", 2, {
      min: 0,
      step: 1,
    }),
    buffer: F.number("Buffer", 10, {
      min: 0,
      max: 50,
      step: 1,
      unit: "%",
    }),
  },
  presets: [
    {
      slug: "serving-planner",
      name: "Serving Planner",
      description:
        "Plan protein, starch, vegetables, sides, sauce and bread for a guest count, with a buffer for leftovers.",
      category: "kitchen",
      keywords: [
        "serving planner",
        "food quantity calculator",
        "catering portions",
        "guests food planner",
        "party food amounts",
      ],
      legacySlugs: [],
      copy: {
        example: "12 guests + 10% buffer → 14 servings, 2.52 kg protein and 840 ml sauce",
        howTo: [
          "Enter the number of guests and how many sides you will serve",
          "Add a buffer percentage for extra portions and leftovers",
          "Shop from the protein, starch, vegetable, sauce and bread totals",
        ],
        faq: [
          {
            q: "Does the buffer replace leftovers?",
            a: "No. The buffer increases every ingredient estimate, so it covers both bigger appetites and a little extra. Use a smaller buffer if you deliberately plan on leftovers.",
          },
          {
            q: "Why are the amounts in kilograms?",
            a: "The planner uses per-person gram estimates for shopping, then displays them in kilograms. The sauce stays in millilitres because it is easier to buy by volume.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    guests: numberOption(options["guests"], 12),
    sides: numberOption(options["sides"], 2),
    buffer: numberOption(options["buffer"], 10),
  }),
})
