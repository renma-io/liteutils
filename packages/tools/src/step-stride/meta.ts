import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "step-stride",
  kind: "compute",
  layout: "form",
  icon: "pulse",
  output: "text",
  fields: {
    steps: F.number("Steps", 10000, {
      min: 1,
      max: 200000,
      step: 100,
      hint: "Whole steps, for example 10000.",
    }),
    stride: F.number("Stride length", 0.75, {
      min: 0,
      max: 3,
      step: 0.01,
      unit: "m / cm",
      hint: "Set 0 to estimate from height.",
    }),
    strideUnit: F.choice("Stride unit", "m", [
      ["m", "Metres"],
      ["cm", "Centimetres"],
    ]),
    height: F.number("Height (optional)", 175, {
      min: 0,
      max: 250,
      step: 0.1,
      unit: "cm",
      hint: "Used only when stride is 0.",
    }),
    outputUnit: F.choice("Output unit", "km", [
      ["km", "Kilometres"],
      ["mi", "Miles"],
    ]),
  },
  presets: [
    {
      slug: "step-stride",
      name: "Step Stride",
      description:
        "Convert a step count and stride length into kilometres or miles, with a height-based stride estimate.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "step stride",
        "steps to distance",
        "stride length",
        "walking distance",
        "step calculator",
      ],
      legacySlugs: [],
      copy: {
        example: "10,000 steps at 0.75 m → 7.50 km",
        howTo: [
          "Enter the number of steps as a whole number",
          "Set your stride in metres or centimetres, or leave it at 0 to estimate from height",
          "Choose kilometres or miles and read the distance",
        ],
        faq: [
          {
            q: "How do I measure my stride?",
            a: "Walk 10 steps, measure the total distance and divide by 10. Measure at your normal walking pace, because stride shortens when you slow down.",
          },
          {
            q: "Why is this different from my fitness watch?",
            a: "A watch may use GPS, accelerometer estimates or a stride set in your profile. Stride also changes with pace, shoes and terrain, so treat the distance as an estimate rather than a measured route.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    steps: numberOption(options["steps"], 10000),
    stride: numberOption(options["stride"], 0.75),
    strideUnit: options["strideUnit"] === "cm" ? "cm" : "m",
    height: numberOption(options["height"], 175),
    outputUnit: options["outputUnit"] === "mi" ? "mi" : "km",
  }),
})
