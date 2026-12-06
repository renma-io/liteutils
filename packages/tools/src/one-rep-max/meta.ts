import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "one-rep-max",
  kind: "compute",
  layout: "form",
  icon: "pulse",
  output: "text",
  fields: {
    weight: F.number("Weight lifted", 100, {
      min: 0.1,
      max: 1000,
      step: 0.5,
      unit: "kg",
    }),
    reps: F.number("Reps", 5, {
      min: 1,
      max: 30,
      step: 1,
    }),
  },
  presets: [
    {
      slug: "one-rep-max",
      name: "One Rep Max Calculator",
      description:
        "Estimate a one-rep max from a weight and rep count using Epley, Brzycki and Lombardi, plus training loads.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "one rep max",
        "1rm calculator",
        "epley formula",
        "brzycki formula",
        "lifting max",
      ],
      legacySlugs: [],
      copy: {
        example: "100 kg × 5 reps → 115.5 kg estimated 1RM",
        howTo: [
          "Enter a weight you lifted for a clean set",
          "Add the number of reps you completed",
          "Compare the three formulas and use the training-load table",
        ],
        faq: [
          {
            q: "Which formula is most accurate?",
            a: "None is universally best. The calculator averages Epley, Brzycki and Lombardi to reduce the influence of any one formula, but the result is still an estimate and is least reliable above 10 reps.",
          },
          {
            q: "Should I test a true one-rep max?",
            a: "Only with safe technique and a spotter. Most lifters get a useful training estimate from a hard set of three to six reps without the risk of a maximal single.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    weight: numberOption(options["weight"], 100),
    reps: numberOption(options["reps"], 5),
  }),
})
