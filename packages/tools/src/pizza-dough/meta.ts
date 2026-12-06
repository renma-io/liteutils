import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "pizza-dough",
  kind: "compute",
  layout: "form",
  icon: "pot",
  output: "text",
  fields: {
    balls: F.number("Dough balls", 4, {
      min: 1,
      step: 1,
    }),
    ballWeight: F.number("Weight per ball", 250, {
      min: 50,
      step: 5,
      unit: "g",
    }),
    hydration: F.number("Hydration", 65, {
      min: 40,
      max: 100,
      step: 1,
      unit: "%",
    }),
    salt: F.number("Salt", 2.5, {
      min: 0,
      max: 8,
      step: 0.1,
      unit: "%",
    }),
    yeast: F.number("Instant yeast", 0.5, {
      min: 0,
      max: 3,
      step: 0.1,
      unit: "%",
    }),
  },
  presets: [
    {
      slug: "pizza-dough",
      name: "Pizza Dough Calculator",
      description:
        "Scale pizza dough by ball count and weight, with flour, water, salt and instant yeast for any hydration.",
      category: "kitchen",
      keywords: [
        "pizza dough calculator",
        "dough ball weight",
        "pizza hydration",
        "dough recipe scaler",
        "yeast percentage",
      ],
      legacySlugs: [],
      copy: {
        example: "4 × 250 g balls at 65% hydration → 595 g flour and 387 g water",
        howTo: [
          "Enter the number of dough balls and the weight you want each one to be",
          "Set the hydration, salt and instant yeast percentages",
          "Mix the flour and water, rest, then add the salt and yeast",
        ],
        faq: [
          {
            q: "Does the ball weight include everything?",
            a: "Yes. The flour, water, salt and yeast add up to the total dough weight, so each baked ball starts at the weight you entered before any trimming or waste.",
          },
          {
            q: "What hydration should I start with?",
            a: "Start around 60–65% for a hand-stretched pizza. Higher hydration gives a more open crumb but is harder to handle, especially with all-purpose flour.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    balls: numberOption(options["balls"], 4),
    ballWeight: numberOption(options["ballWeight"], 250),
    hydration: numberOption(options["hydration"], 65),
    salt: numberOption(options["salt"], 2.5),
    yeast: numberOption(options["yeast"], 0.5),
  }),
})
