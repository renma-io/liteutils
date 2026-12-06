import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const timeOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined || value.trim().length === 0) return fallback
  return value.trim()
}

export const meta = defineMeta({
  id: "sleep-calculator",
  kind: "compute",
  layout: "form",
  icon: "moon",
  output: "text",
  fields: {
    mode: F.choice(
      "I know my…",
      "wake",
      [
        ["wake", "Wake time"],
        ["bedtime", "Bedtime"],
      ],
      { control: "select" },
    ),
    wakeTime: F.text("Wake time", "07:00", {
      placeholder: "07:00",
      hint: "24-hour or 12-hour, for example 07:00 or 7:00 AM.",
    }),
    bedtime: F.text("Bedtime", "23:00", {
      placeholder: "23:00",
      hint: "Used when solving from a bedtime.",
    }),
    cycles: F.number("Target cycles", 6, {
      min: 1,
      max: 12,
      step: 1,
      hint: "90 minutes per cycle, plus 15 minutes to fall asleep.",
    }),
  },
  presets: [
    {
      slug: "sleep-calculator",
      name: "Sleep Calculator",
      description:
        "Find bedtimes from a wake time or wake times from a bedtime across 90-minute sleep cycles with a 15-minute buffer.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "sleep calculator",
        "sleep cycles",
        "bedtime calculator",
        "wake time calculator",
        "90 minute cycles",
      ],
      legacySlugs: [],
      copy: {
        example: "wake at 07:00, 6 cycles → bedtime 21:45",
        howTo: [
          "Choose whether you know your wake time or your bedtime",
          "Enter the time in 24-hour or 12-hour form",
          "Pick a target cycle count and use the table to compare nearby options",
        ],
        faq: [
          {
            q: "Why does the calculator add 15 minutes?",
            a: "The 15-minute buffer is an estimate of how long it takes to fall asleep. The cycle times are measured from when you are actually asleep, not when you get into bed.",
          },
          {
            q: "Are sleep cycles always 90 minutes?",
            a: "No. Ninety minutes is an average. Cycle length varies through the night and from person to person, so wake feeling refreshed rather than treating the table as exact.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: options["mode"] === "bedtime" ? "bedtime" : "wake",
    wakeTime: timeOption(options["wakeTime"], "07:00"),
    bedtime: timeOption(options["bedtime"], "23:00"),
    cycles: numberOption(options["cycles"], 6),
  }),
})
