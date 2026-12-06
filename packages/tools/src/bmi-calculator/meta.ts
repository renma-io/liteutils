import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "bmi-calculator",
  kind: "compute",
  layout: "form",
  icon: "pulse",
  output: "text",
  fields: {
    units: F.choice("Units", "metric", [
      ["metric", "Metric (cm, kg)"],
      ["imperial", "Imperial (in, lb)"],
    ]),
    height: F.number("Height", 175, {
      min: 1,
      max: 300,
      step: 0.1,
      unit: "cm / in",
      hint: "Metric: centimetres. Imperial: inches (5 ft 9 in = 69 in).",
    }),
    weight: F.number("Weight", 70, {
      min: 1,
      max: 1000,
      step: 0.1,
      unit: "kg / lb",
      hint: "Metric: kilograms. Imperial: pounds.",
    }),
  },
  presets: [
    {
      slug: "bmi-calculator",
      name: "BMI Calculator",
      description:
        "Find BMI and the healthy weight range for a height in metric or imperial units, with a plain band.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: ["bmi", "body mass index", "healthy weight", "body index", "health calculator"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "175 cm and 70 kg → BMI 22.9, healthy range 56.7–76.3 kg",
        howTo: [
          "Choose metric or imperial units",
          "Enter the height and weight in the units shown",
          "Read the BMI, band and healthy weight range",
        ],
        faq: [
          {
            q: "Does BMI measure body fat?",
            a: "No. It is a screening estimate based on height and weight. It does not separate muscle from fat or account for age and body shape.",
          },
          {
            q: "Which units should I use?",
            a: "Metric uses centimetres and kilograms. Imperial uses inches and pounds; 5 ft 9 in is 69 inches.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    units: options["units"] === "imperial" ? "imperial" : "metric",
    height: numberOption(options["height"], 175),
    weight: numberOption(options["weight"], 70),
  }),
})
