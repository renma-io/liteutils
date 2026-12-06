import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "heart-rate-zones",
  kind: "compute",
  layout: "form",
  icon: "heart",
  output: "text",
  fields: {
    method: F.choice(
      "Max HR source",
      "age",
      [
        ["age", "From age (220 − age)"],
        ["max", "Enter max HR"],
      ],
      { control: "select" },
    ),
    age: F.number("Age", 30, {
      min: 10,
      max: 100,
      step: 1,
      unit: "years",
    }),
    maxHr: F.number("Max HR", 190, {
      min: 100,
      max: 230,
      step: 1,
      unit: "bpm",
    }),
    restingHr: F.number("Resting HR", 0, {
      min: 0,
      max: 150,
      step: 1,
      unit: "bpm",
      hint: "Optional. Leave at 0 to base zones on max HR; add it for a personal reserve.",
    }),
  },
  presets: [
    {
      slug: "heart-rate-zones",
      name: "Heart Rate Zones",
      description:
        "Build five Karvonen heart-rate zones from age or a measured max heart rate, with an optional resting rate.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "heart rate zones",
        "karvonen calculator",
        "max heart rate",
        "training zones",
        "zone 2 heart rate",
      ],
      legacySlugs: [],
      copy: {
        example: "age 30, resting 60 bpm → max 190 bpm and zone 2 at 138–151 bpm",
        howTo: [
          "Choose whether to estimate max HR from age or enter a measured value",
          "Add a resting heart rate for Karvonen zones, or leave it at 0",
          "Use the five bpm ranges to plan easy, moderate and hard sessions",
        ],
        faq: [
          {
            q: "What is the difference between the two methods?",
            a: "With a resting heart rate the zones use heart-rate reserve: resting plus a percentage of the gap to max. Leaving it at 0 falls back to a straight percentage of max HR, which is simpler but less personal.",
          },
          {
            q: "Is 220 minus age accurate?",
            a: "It is a population average and can be off by 10–15 bpm for an individual. A measured max from a supervised test is better, and the zones are still estimates rather than medical advice.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    method: options["method"] === "max" ? "max" : "age",
    age: numberOption(options["age"], 30),
    maxHr: numberOption(options["maxHr"], 190),
    restingHr: numberOption(options["restingHr"], 0),
  }),
})
