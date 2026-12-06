import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "body-fat-calculator",
  kind: "compute",
  layout: "form",
  icon: "pulse",
  output: "text",
  fields: {
    sex: F.choice(
      "Sex",
      "male",
      [
        ["male", "Male"],
        ["female", "Female"],
      ],
      { hint: "The Navy formula uses a different tape set for each." },
    ),
    height: F.number("Height", 180, {
      min: 100,
      max: 250,
      step: 0.1,
      unit: "cm",
    }),
    waist: F.number("Waist", 85, {
      min: 30,
      max: 250,
      step: 0.1,
      unit: "cm",
      hint: "Men: at the navel. Women: at the narrowest point.",
    }),
    neck: F.number("Neck", 38, {
      min: 20,
      max: 80,
      step: 0.1,
      unit: "cm",
    }),
    hip: F.number("Hip", 95, {
      min: 30,
      max: 250,
      step: 0.1,
      unit: "cm",
      hint: "Required for the female formula; ignored for male.",
    }),
    weight: F.number("Weight", 80, {
      min: 20,
      max: 400,
      step: 0.1,
      unit: "kg",
      hint: "Used for fat and lean mass.",
    }),
  },
  presets: [
    {
      slug: "body-fat-calculator",
      name: "Body Fat Calculator",
      description:
        "Estimate body fat with the US Navy tape formula, plus fat mass, lean mass and an ACE-style range.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "body fat calculator",
        "navy body fat",
        "body fat percentage",
        "fat mass",
        "lean mass",
      ],
      legacySlugs: [],
      copy: {
        example: "male, 180 cm, waist 85 cm, neck 38 cm, 80 kg → 16.1% body fat",
        howTo: [
          "Choose sex and enter height, weight, waist and neck",
          "Add the hip measurement when using the female formula",
          "Read the body fat estimate, band and fat and lean mass",
        ],
        faq: [
          {
            q: "Is the Navy tape formula as accurate as a DEXA scan?",
            a: "No. It is a field estimate that can move with measurement technique, hydration and where the tape sits. Use the same method each time to compare your own trend.",
          },
          {
            q: "Why does the female formula need a hip measurement?",
            a: "The female Navy equation uses waist, hip and neck circumferences. The male equation uses waist and neck only, so the hip field is ignored for men.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    sex: options["sex"] === "female" ? "female" : "male",
    height: numberOption(options["height"], 180),
    waist: numberOption(options["waist"], 85),
    neck: numberOption(options["neck"], 38),
    hip: numberOption(options["hip"], 95),
    weight: numberOption(options["weight"], 80),
  }),
})
