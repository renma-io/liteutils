import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "water-intake",
  kind: "compute",
  layout: "form",
  icon: "droplet",
  output: "text",
  fields: {
    weight: F.number("Weight", 70, {
      min: 20,
      max: 400,
      step: 0.1,
      unit: "kg",
    }),
    exercise: F.number("Exercise", 60, {
      min: 0,
      max: 600,
      step: 5,
      unit: "min/day",
    }),
    climate: F.choice("Climate", "temperate", [
      ["temperate", "Temperate"],
      ["hot", "Hot or humid"],
      ["cold", "Cold"],
    ]),
  },
  presets: [
    {
      slug: "water-intake",
      name: "Water Goal",
      description:
        "Estimate daily fluid needs from body weight, exercise minutes and climate in litres, cups and fluid ounces.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "water intake",
        "water goal",
        "daily water",
        "hydration calculator",
        "drink water",
      ],
      legacySlugs: [],
      copy: {
        example: "70 kg, 60 min exercise, temperate → 2.8 L/day",
        howTo: [
          "Enter your body weight in kilograms",
          "Add the minutes of exercise in a typical day and choose the climate",
          "Read the daily estimate in litres, cups, millilitres and fluid ounces",
        ],
        faq: [
          {
            q: "Does food count toward the estimate?",
            a: "No. This is a fluid estimate. Food, especially fruit and vegetables, also supplies water, so the total you drink can be lower than the figure shown.",
          },
          {
            q: "How much does hot weather add?",
            a: "The hot or humid setting adds 10% to the base and exercise amounts. Cold weather does not increase the estimate here, but warm clothing and indoor heating can still change what you need.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    weight: numberOption(options["weight"], 70),
    exercise: numberOption(options["exercise"], 60),
    climate:
      options["climate"] === "hot" ? "hot" : options["climate"] === "cold" ? "cold" : "temperate",
  }),
})
