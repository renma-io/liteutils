import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "sourdough-hydration",
  kind: "compute",
  layout: "form",
  icon: "droplet",
  output: "text",
  fields: {
    flour: F.number("Flour", 500, {
      min: 1,
      step: 1,
      unit: "g",
    }),
    hydration: F.number("Target hydration", 75, {
      min: 1,
      max: 120,
      step: 1,
      unit: "%",
    }),
    starter: F.number("Starter", 100, {
      min: 0,
      step: 1,
      unit: "g",
    }),
    starterHydration: F.number("Starter hydration", 100, {
      min: 1,
      max: 200,
      step: 1,
      unit: "%",
    }),
    salt: F.number("Salt", 2, {
      min: 0,
      max: 10,
      step: 0.1,
      unit: "%",
    }),
  },
  presets: [
    {
      slug: "sourdough-hydration",
      name: "Sourdough Hydration Calculator",
      description:
        "Work out total flour, water, salt and dough weight from your flour, target hydration and starter.",
      category: "kitchen",
      keywords: [
        "sourdough hydration",
        "starter hydration",
        "bread hydration calculator",
        "sourdough formula",
        "dough weight",
      ],
      legacySlugs: [],
      copy: {
        example: "500 g flour, 75% hydration, 100 g starter → 77.27% total hydration",
        howTo: [
          "Enter the flour weight and the hydration you want in the final dough",
          "Add the starter weight and its own hydration percentage",
          "Use the total flour and water figures, including what the starter contributes",
        ],
        faq: [
          {
            q: "Why is the total hydration higher than the target?",
            a: "The starter already contains water. The calculator adds that water to the water you mix in, so the final dough hydration is higher than the target you entered for the added water.",
          },
          {
            q: "Is the salt measured against added flour or total flour?",
            a: "Against total flour, including the flour in the starter. That keeps the salt percentage accurate when you change how much starter you use.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    flour: numberOption(options["flour"], 500),
    hydration: numberOption(options["hydration"], 75),
    starter: numberOption(options["starter"], 100),
    starterHydration: numberOption(options["starterHydration"], 100),
    salt: numberOption(options["salt"], 2),
  }),
})
