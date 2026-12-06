import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

type Activity = "sedentary" | "light" | "moderate" | "active" | "very-active"

const activityOf = (value: string | undefined): Activity => {
  if (
    value === "sedentary" ||
    value === "light" ||
    value === "moderate" ||
    value === "active" ||
    value === "very-active"
  ) {
    return value
  }
  return "moderate"
}

export const meta = defineMeta({
  id: "tdee-calculator",
  kind: "compute",
  layout: "form",
  icon: "flame",
  output: "text",
  fields: {
    sex: F.choice("Sex", "male", [
      ["male", "Male"],
      ["female", "Female"],
    ]),
    age: F.number("Age", 30, {
      min: 15,
      max: 120,
      step: 1,
      unit: "years",
    }),
    height: F.number("Height", 180, {
      min: 100,
      max: 250,
      step: 0.1,
      unit: "cm",
    }),
    weight: F.number("Weight", 80, {
      min: 30,
      max: 400,
      step: 0.1,
      unit: "kg",
    }),
    activity: F.choice("Activity", "moderate", [
      ["sedentary", "Sedentary — little or no exercise"],
      ["light", "Light — 1–3 days a week"],
      ["moderate", "Moderate — 3–5 days a week"],
      ["active", "Active — 6–7 days a week"],
      ["very-active", "Very active — hard training or physical job"],
    ]),
  },
  presets: [
    {
      slug: "tdee-calculator",
      name: "TDEE Calculator",
      description:
        "Estimate daily calorie needs with the Mifflin-St Jeor BMR formula and a typical activity level.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "tdee calculator",
        "daily calorie needs",
        "bmr calculator",
        "maintenance calories",
        "mifflin st jeor",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "male, 80 kg, 180 cm, 30, moderate → 2,759 kcal/day",
        howTo: [
          "Choose sex and enter age, height and weight",
          "Pick the activity level that matches a typical week",
          "Read the daily estimate and compare it with your recent intake",
        ],
        faq: [
          {
            q: "Which formula is used?",
            a: "BMR comes from Mifflin-St Jeor, then the activity multiplier estimates total daily energy expenditure. It is a planning figure, not a measurement.",
          },
          {
            q: "Should I eat exactly this many calories?",
            a: "No. Use it as a starting point for two or three weeks, then adjust by what your weight actually does. Pregnancy, illness and hard training change real needs.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    sex: options["sex"] === "female" ? "female" : "male",
    age: numberOption(options["age"], 30),
    height: numberOption(options["height"], 180),
    weight: numberOption(options["weight"], 80),
    activity: activityOf(options["activity"]),
  }),
})
