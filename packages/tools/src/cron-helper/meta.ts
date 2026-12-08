import { F, defineMeta } from "@liteutils/toolkit"

/**
 * The next runs depend on the visitor's clock, so the page is never
 * prerendered with a build machine's dates.
 */
export const meta = defineMeta({
  id: "cron-helper",
  kind: "compute",
  layout: "form",
  icon: "clock",
  nondeterministic: true,
  output: "text",
  fields: {
    expression: F.text("Cron expression", "0 9 * * 1-5", {
      mono: true,
      placeholder: "0 9 * * 1-5",
      hint: "Five fields: minute, hour, day of month, month and day of week.",
    }),
    timezone: F.choice(
      "Show times in",
      "local",
      [
        ["local", "Local time"],
        ["utc", "UTC"],
      ],
      { control: "segmented" },
    ),
    count: F.number("How many runs", 5, { min: 1, max: 10, step: 1 }),
  },
  presets: [
    {
      slug: "cron-helper",
      name: "Cron Expression Helper",
      description:
        "Read a five-field cron expression, see it in plain English and list the next times it would run.",
      category: "developer",
      keywords: ["cron expression", "cron helper", "crontab", "cron schedule", "next cron run"],
      copy: {
        example: "0 9 * * 1-5 → weekdays at 09:00, with the next five dates listed",
        howTo: [
          "Paste a five-field cron expression",
          "Choose local time or UTC for the listed runs",
          "Check the English description and the next run table",
        ],
        faq: [
          {
            q: "Which cron dialect is this?",
            a: "The classic five-field Unix form. It supports *, steps, ranges, lists and three-letter month and weekday names. Six-field expressions with seconds, and the @daily shortcuts, are not accepted.",
          },
          {
            q: "How do day-of-month and day-of-week combine?",
            a: "When both fields are restricted, a day matches if either one matches, as in Vixie cron. When only one is restricted, only that field decides.",
          },
          {
            q: "Why can a scheduled time be missing?",
            a: "A local clock can skip an hour when daylight saving time starts. A time inside that gap does not exist, so the search skips it and lists the next real run.",
          },
        ],
      },
    },
  ],
})
