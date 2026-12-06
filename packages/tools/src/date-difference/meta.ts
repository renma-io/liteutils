import { F, defineMeta } from "@liteutils/toolkit"

const textOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined || value.trim().length === 0) return fallback
  return value.trim()
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

export const meta = defineMeta({
  id: "date-difference",
  kind: "compute",
  layout: "form",
  icon: "clock",
  output: "text",
  fields: {
    start: F.text("Start date", "2026-01-01", {
      placeholder: "YYYY-MM-DD",
      hint: "The first date. An earlier end date is handled as a reversed range.",
    }),
    end: F.text("End date", "2026-02-01", {
      placeholder: "YYYY-MM-DD",
      hint: "The second date.",
    }),
    businessDays: F.toggle("Count business days", true, {
      hint: "Weekdays only, excluding weekends.",
    }),
  },
  presets: [
    {
      slug: "date-difference",
      name: "Date Difference",
      description:
        "Count days, weeks and business days between two dates, including reversed ranges and leap years.",
      category: "utilities",
      alsoIn: ["business"],
      keywords: [
        "date difference",
        "days between dates",
        "business days",
        "date calculator",
        "weeks between",
      ],
      legacySlugs: [],
      copy: {
        example: "2026-01-01 → 2026-02-01 → 31 days, 4 weeks 3 days, 21 business days",
        howTo: [
          "Enter the two dates as YYYY-MM-DD",
          "Keep Count business days on to exclude weekends",
          "Read the calendar gap, weeks and total days",
        ],
        faq: [
          {
            q: "What happens if I enter the dates backwards?",
            a: "The calculator swaps them to the earlier and later date, labels the range as reversed, and returns the same positive difference.",
          },
          {
            q: "How are business days counted?",
            a: "Weekends are excluded from the total and the range is counted forward from the earlier date. Public holidays are not known to the browser and are not removed.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    start: textOption(options["start"], "2026-01-01"),
    end: textOption(options["end"], "2026-02-01"),
    businessDays: booleanOption(options["businessDays"], true),
  }),
})
