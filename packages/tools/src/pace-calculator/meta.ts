import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "pace-calculator",
  kind: "compute",
  layout: "form",
  icon: "pulse",
  output: "text",
  fields: {
    mode: F.choice("Solve for", "time", [
      ["time", "Pace from time"],
      ["pace", "Time from pace"],
    ]),
    distance: F.number("Distance", 10, { min: 0.01, max: 1000, step: 0.01 }),
    distanceUnit: F.choice("Distance unit", "km", [
      ["km", "Kilometres"],
      ["mi", "Miles"],
    ]),
    hours: F.number("Hours", 0, {
      min: 0,
      max: 99,
      step: 1,
      visibleWhen: { field: "mode", is: ["time"] },
    }),
    minutes: F.number("Minutes", 50, {
      min: 0,
      max: 59,
      step: 1,
      visibleWhen: { field: "mode", is: ["time"] },
    }),
    seconds: F.number("Seconds", 0, {
      min: 0,
      max: 59,
      step: 1,
      visibleWhen: { field: "mode", is: ["time"] },
    }),
    pace: F.text("Pace (min:sec)", "5:00", {
      hint: "Per kilometre or mile, matching the distance unit.",
      visibleWhen: { field: "mode", is: ["pace"] },
    }),
  },
  presets: [
    {
      slug: "pace-calculator",
      name: "Pace Calculator",
      description:
        "Find running pace, speed and even race splits from a finish time or a target pace.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: ["pace calculator", "running pace", "split times", "race pace", "speed calculator"],
      legacySlugs: [],
      copy: {
        example: "10 km in 50:00 → 5:00 /km · 12.0 km/h · 1:45:29 half marathon",
        howTo: [
          "Choose whether you know a finish time or a target pace",
          "Enter the distance and switch between kilometres and miles",
          "Read the pace, speed and even splits for common race distances",
        ],
        faq: [
          {
            q: "Can I use miles instead of kilometres?",
            a: "Yes. The distance unit sets the pace unit too, and the result also shows the equivalent pace in the other unit.",
          },
          {
            q: "Are the race splits realistic?",
            a: "They assume an even effort for the whole race. Hills, heat and fatigue change real splits, so treat them as a planning target rather than a prediction.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: options["mode"] === "pace" ? "pace" : "time",
    distance: numberOption(options["distance"], 10),
    distanceUnit: options["distanceUnit"] === "mi" ? "mi" : "km",
    hours: Math.max(0, numberOption(options["hours"], 0)),
    minutes: Math.max(0, numberOption(options["minutes"], 50)),
    seconds: Math.max(0, numberOption(options["seconds"], 0)),
    pace: options["pace"] ?? "5:00",
  }),
})
