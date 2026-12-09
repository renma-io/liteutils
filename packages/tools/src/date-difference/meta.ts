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
    mode: F.choice("Mode", "difference", [
      ["difference", "Difference between dates"],
      ["add", "Add or subtract days"],
    ]),
    start: F.text("Start date", "2026-01-01", {
      placeholder: "YYYY-MM-DD",
      hint: "The first date. An earlier end date is handled as a reversed range.",
    }),
    end: F.text("End date", "2026-02-01", {
      placeholder: "YYYY-MM-DD",
      hint: "The second date.",
      visibleWhen: { field: "mode", is: ["difference"] },
    }),
    businessDays: F.toggle("Count business days", true, {
      hint: "Weekdays only, excluding weekends.",
      visibleWhen: { field: "mode", is: ["difference"] },
    }),
    amount: F.number("Amount", 30, {
      min: 0,
      max: 100_000,
      step: 1,
      hint: "A whole number of the unit below.",
      visibleWhen: { field: "mode", is: ["add"] },
    }),
    unit: F.choice(
      "Unit",
      "days",
      [
        ["days", "Days"],
        ["weeks", "Weeks"],
        ["months", "Months"],
        ["years", "Years"],
      ],
      { visibleWhen: { field: "mode", is: ["add"] } },
    ),
    direction: F.choice(
      "Direction",
      "add",
      [
        ["add", "Add"],
        ["subtract", "Subtract"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["add"] } },
    ),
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
    {
      slug: "add-days",
      name: "Add / Subtract Days",
      description:
        "Move a date forward or back by whole days, weeks, months or years and see the weekday it lands on.",
      category: "utilities",
      keywords: [
        "add days to a date",
        "subtract days",
        "date offset calculator",
        "add weeks",
        "add months to date",
      ],
      locked: { mode: "add" },
      copy: {
        example: "2026-01-01 + 30 days → 2026-01-31, a Saturday",
        howTo: [
          "Enter the starting date as YYYY-MM-DD",
          "Choose add or subtract, then the amount and unit",
          "Read the resulting date, its weekday and the days moved",
        ],
        faq: [
          {
            q: "How do month and year offsets handle the end of the month?",
            a: "The day is kept where the target month has it. 31 January plus one month lands on 28 February, or 29 February in a leap year, instead of rolling into March.",
          },
          {
            q: "Are weekends skipped?",
            a: "No. This page moves calendar days. The Date Difference preset counts business days when you need weekdays only.",
          },
          {
            q: "Can I subtract instead of add?",
            a: "Yes. Pick Subtract and the offset is removed from the starting date. The days moved value is then negative.",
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
