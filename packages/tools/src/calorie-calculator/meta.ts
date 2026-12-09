import { F, defineMeta } from "@liteutils/toolkit"

const ACTIVITY = [
  ["sedentary", "Sedentary"],
  ["light", "Lightly active"],
  ["moderate", "Moderately active"],
  ["active", "Very active"],
  ["extra", "Extra active"],
] as const

export const meta = defineMeta({
  id: "calorie-calculator",
  kind: "compute",
  layout: "form",
  icon: "flame",
  output: "text",
  fields: {
    sex: F.choice("Sex", "male", [
      ["male", "Male"],
      ["female", "Female"],
    ]),
    age: F.number("Age", 30, { min: 13, max: 120, step: 1, unit: "years" }),
    units: F.choice("Units", "metric", [
      ["metric", "Metric"],
      ["imperial", "Imperial"],
    ]),
    weightKg: F.number("Weight", 70, {
      min: 20,
      max: 400,
      step: 0.1,
      unit: "kg",
      visibleWhen: { field: "units", is: ["metric"] },
    }),
    heightCm: F.number("Height", 175, {
      min: 100,
      max: 250,
      step: 0.1,
      unit: "cm",
      visibleWhen: { field: "units", is: ["metric"] },
    }),
    weightLb: F.number("Weight", 154, {
      min: 44,
      max: 880,
      step: 0.1,
      unit: "lb",
      visibleWhen: { field: "units", is: ["imperial"] },
    }),
    heightIn: F.number("Height", 69, {
      min: 39,
      max: 98,
      step: 0.1,
      unit: "in",
      visibleWhen: { field: "units", is: ["imperial"] },
    }),
    activity: F.choice("Activity", "moderate", ACTIVITY, { control: "select" }),
  },
  presets: [
    {
      slug: "calorie-calculator",
      name: "Calorie Calculator (TDEE)",
      description:
        "Estimate resting and daily calories with the Mifflin-St Jeor equation, then compare five activity levels.",
      category: "utilities",
      keywords: [
        "calorie calculator",
        "tdee calculator",
        "bmr calculator",
        "daily calories",
        "maintenance calories",
      ],
      copy: {
        example: "A 30-year-old man, 70 kg and 175 cm, moderately active → about 2,556 kcal a day",
        howTo: [
          "Choose metric or imperial and enter your age, weight and height",
          "Pick the activity level closest to a normal week",
          "Read your daily total and compare the other activity levels",
        ],
        faq: [
          {
            q: "What is the difference between BMR and TDEE?",
            a: "BMR is the energy the body uses at complete rest. TDEE adds the movement in your day, from sitting and walking to exercise, so it is the better starting point for a daily calorie target.",
          },
          {
            q: "Which equation does this use?",
            a: "The Mifflin-St Jeor equation, which is a common estimate for adults. It is not a medical measurement, and body composition, medication and health conditions can move the real number.",
          },
          {
            q: "How big is the mild loss or gain target?",
            a: "The two side targets add or subtract 250 kcal from maintenance, roughly a quarter of a kilogram a week. Larger deficits are not automatically better; check with a professional before a big change.",
          },
        ],
      },
    },
  ],
})
