import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "waist-to-height",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "text",
  fields: {
    waist: F.number("Waist", 80, {
      min: 30,
      max: 250,
      step: 0.1,
      unit: "cm",
      hint: "Measure at the narrowest point, keeping the tape level.",
    }),
    height: F.number("Height", 175, {
      min: 100,
      max: 250,
      step: 0.1,
      unit: "cm",
    }),
  },
  presets: [
    {
      slug: "waist-to-height",
      name: "Waist Ratio",
      description:
        "Compare waist and height to get the waist-to-height ratio, its screening band and a target waist range.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "waist to height",
        "waist ratio",
        "waist height ratio",
        "health screening",
        "waist measurement",
      ],
      legacySlugs: [],
      copy: {
        example: "80 cm waist, 175 cm height → 0.46",
        howTo: [
          "Measure the waist at its narrowest point, keeping the tape level",
          "Enter waist and height in centimetres",
          "Read the ratio, risk band and the healthy waist range for that height",
        ],
        faq: [
          {
            q: "What is a healthy waist-to-height ratio?",
            a: "Below 0.5 is the common screening target. The calculator shows 0.50–0.59 as increased and 0.60 or above as high; these bands are a screen, not a diagnosis.",
          },
          {
            q: "Where should I measure my waist?",
            a: "Measure at the narrowest point between the ribs and hips, keeping the tape level and snug without compressing the skin. Measure at the same point each time so the trend is comparable.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    waist: numberOption(options["waist"], 80),
    height: numberOption(options["height"], 175),
  }),
})
