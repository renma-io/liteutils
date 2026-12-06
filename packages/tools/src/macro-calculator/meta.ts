import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "macro-calculator",
  kind: "compute",
  layout: "form",
  icon: "pulse",
  output: "text",
  fields: {
    calories: F.number("Calories", 2200, {
      min: 1,
      max: 10_000,
      step: 10,
      unit: "kcal",
    }),
    protein: F.number("Protein", 30, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
    }),
    carbs: F.number("Carbs", 40, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
    }),
    fat: F.number("Fat", 30, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
    }),
  },
  presets: [
    {
      slug: "macro-calculator",
      name: "Macro Calculator",
      description:
        "Turn calories and a protein, carb and fat percentage split into daily grams and calories per macro.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "macro calculator",
        "macro split",
        "protein carbs fat grams",
        "calorie split",
        "daily macros",
      ],
      legacySlugs: [],
      copy: {
        example: "2,200 kcal at 30/40/30 → 165 g protein, 220 g carbs and 73 g fat",
        howTo: [
          "Enter your daily calorie target",
          "Set protein, carb and fat percentages that add up to 100",
          "Use the gram targets to plan meals, then adjust by how you feel and perform",
        ],
        faq: [
          {
            q: "Do the percentages have to add up to exactly 100?",
            a: "Yes, within a small rounding tolerance. The calculator checks the split before converting calories to grams so the totals stay consistent.",
          },
          {
            q: "Why are the grams rounded?",
            a: "Calories are divided by 4 kcal per gram for protein and carbs and 9 kcal per gram for fat, then rounded to whole grams. The calorie labels use the unrounded split.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    calories: numberOption(options["calories"], 2200),
    protein: numberOption(options["protein"], 30),
    carbs: numberOption(options["carbs"], 40),
    fat: numberOption(options["fat"], 30),
  }),
})
