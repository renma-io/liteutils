import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const FOODS = ["chicken", "beef", "lamb", "pork", "turkey", "salmon"] as const
type Food = (typeof FOODS)[number]

const isFood = (value: string): value is Food => FOODS.some((food) => food === value)

export const meta = defineMeta({
  id: "cooking-time",
  kind: "compute",
  layout: "form",
  icon: "flame",
  output: "text",
  fields: {
    food: F.choice("Food", "chicken", [
      ["chicken", "Chicken"],
      ["beef", "Beef roast"],
      ["lamb", "Lamb"],
      ["pork", "Pork"],
      ["turkey", "Turkey"],
      ["salmon", "Salmon"],
    ]),
    weight: F.number("Weight", 1.5, {
      min: 0.1,
      step: 0.1,
      unit: "kg",
    }),
    temperature: F.number("Oven", 200, {
      min: 80,
      max: 250,
      step: 5,
      unit: "°C",
    }),
  },
  presets: [
    {
      slug: "cooking-time",
      name: "Cooking Time Calculator",
      description:
        "Estimate roasting time from meat weight and oven temperature, with a safe internal temperature for each food.",
      category: "kitchen",
      keywords: [
        "cooking time",
        "roast timer",
        "meat cooking time",
        "oven time",
        "safe temperature",
      ],
      legacySlugs: [],
      copy: {
        example: "1.5 kg chicken at 200 °C → 75–90 min, safe at 74 °C",
        howTo: [
          "Choose the food and enter its weight",
          "Set the oven temperature",
          "Use the time range and check the internal temperature before serving",
        ],
        faq: [
          {
            q: "Are these times a food-safety guarantee?",
            a: "No. They are a starting range based on weight. Ovens, cuts and starting temperatures vary, so use a thermometer in the thickest part and follow the safe internal temperature.",
          },
          {
            q: "Why does the oven temperature not change the time?",
            a: "The frozen estimate scales with weight only; the oven temperature is part of the answer but not a multiplier. A hotter oven browns faster, so start checking at the low end.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    food: options["food"] !== undefined && isFood(options["food"]) ? options["food"] : "chicken",
    weight: numberOption(options["weight"], 1.5),
    temperature: numberOption(options["temperature"], 200),
  }),
})
