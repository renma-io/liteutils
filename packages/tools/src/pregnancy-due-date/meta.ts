import { F, defineMeta } from "@liteutils/toolkit"

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u

export const meta = defineMeta({
  id: "pregnancy-due-date",
  kind: "compute",
  layout: "form",
  icon: "heart",
  output: "text",
  fields: {
    method: F.choice(
      "Date to use",
      "lmp",
      [
        ["lmp", "Last menstrual period (LMP)"],
        ["conception", "Conception date"],
      ],
      { control: "select" },
    ),
    date: F.date("Date", "2026-01-01", {
      hint: "Use YYYY-MM-DD. The date picker stores a calendar date without a time zone.",
    }),
  },
  presets: [
    {
      slug: "pregnancy-due-date",
      name: "Pregnancy Due Date Calculator",
      description:
        "Estimate a due date from the last menstrual period or conception date, with trimester and full-term windows.",
      category: "health",
      alsoIn: ["utilities"],
      keywords: [
        "pregnancy due date",
        "due date calculator",
        "lmp calculator",
        "conception date",
        "pregnancy weeks",
      ],
      legacySlugs: [],
      copy: {
        example: "LMP 2026-01-01 → due 2026-10-08, with trimester dates",
        howTo: [
          "Choose whether to use the last menstrual period or a conception date",
          "Pick the date in the calendar field",
          "Read the estimated due date and the trimester windows",
        ],
        faq: [
          {
            q: "How is the due date calculated?",
            a: "The Naegele rule adds 280 days to the last menstrual period. If you enter a conception date, the calculator subtracts 14 days to estimate the LMP and then adds 280 days.",
          },
          {
            q: "Can the date be wrong?",
            a: "Yes. Cycle length, ovulation timing and the dating scan can all shift the estimate. Treat the result as a planning window and confirm it with a clinician.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const date = options["date"]?.trim()
    return {
      method: options["method"] === "conception" ? "conception" : "lmp",
      date: date !== undefined && ISO_DATE.test(date) ? date : "2026-01-01",
    }
  },
})
