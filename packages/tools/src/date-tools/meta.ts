import { F, defineMeta } from "@liteutils/toolkit"

const MODE_OPTIONS = [
  ["countdown", "Countdown"],
  ["duration", "Duration"],
  ["iso", "ISO 8601"],
  ["relative", "Relative time"],
  ["week", "Week number"],
  ["workdays", "Working days"],
] as const

const DATE_HINT = "Local time. Use YYYY-MM-DD or YYYY-MM-DDTHH:mm; an offset is optional."

/**
 * One compute implementation serves the six inventory date tools. Countdown
 * and Relative Time read `ctx.now`, so the implementation is marked
 * nondeterministic and the host computes it after mount; the other four modes
 * are pure functions of their fields. Every preset locks its mode, leaving only
 * that tool's controls visible.
 */
export const meta = defineMeta({
  id: "date-tools",
  kind: "compute",
  layout: "form",
  icon: "clock",
  output: "text",
  nondeterministic: true,
  fields: {
    mode: F.choice("Mode", "countdown", MODE_OPTIONS),
    countdownTarget: F.text("Target date and time", "2027-01-01T00:00", {
      placeholder: "YYYY-MM-DDTHH:mm",
      hint: DATE_HINT,
      visibleWhen: { field: "mode", is: ["countdown"] },
    }),
    duration1: F.text("Duration 1", "1h 30m", {
      placeholder: "1h 30m",
      hint: "Accepts 1h 30m, 90m, 2:20:00 or PT1H30M.",
      visibleWhen: { field: "mode", is: ["duration"] },
    }),
    duration2: F.text("Duration 2", "2:20:00", {
      placeholder: "2:20:00",
      hint: "Clock form is hours, minutes and seconds. Leave a box empty to skip it.",
      visibleWhen: { field: "mode", is: ["duration"] },
    }),
    duration3: F.text("Duration 3", "15m", {
      placeholder: "15m",
      hint: "Optional third duration. Years and calendar months are rejected because their length varies.",
      visibleWhen: { field: "mode", is: ["duration"] },
    }),
    isoInput: F.text("Date and time", "2026-01-01T12:00:00", {
      placeholder: "YYYY-MM-DDTHH:mm:ss",
      hint: DATE_HINT,
      visibleWhen: { field: "mode", is: ["iso"] },
    }),
    relativeInput: F.text("Relative date and time", "2026-12-01T09:00", {
      placeholder: "YYYY-MM-DDTHH:mm",
      hint: DATE_HINT,
      visibleWhen: { field: "mode", is: ["relative"] },
    }),
    weekDate: F.text("Week date", "2026-12-07", {
      placeholder: "YYYY-MM-DD",
      hint: "The calendar date whose ISO week number you want.",
      visibleWhen: { field: "mode", is: ["week"] },
    }),
    workStart: F.text("From", "2026-12-01", {
      placeholder: "YYYY-MM-DD",
      hint: "The first date in the inclusive working-day range.",
      visibleWhen: { field: "mode", is: ["workdays"] },
    }),
    workEnd: F.text("To", "2026-12-31", {
      placeholder: "YYYY-MM-DD",
      hint: "The last date in the inclusive working-day range.",
      visibleWhen: { field: "mode", is: ["workdays"] },
    }),
    holidays: F.text("Holidays to skip", "", {
      multiline: true,
      mono: true,
      placeholder: "2026-12-25, 2026-12-26",
      hint: "Optional YYYY-MM-DD dates separated by spaces, commas or newlines.",
      visibleWhen: { field: "mode", is: ["workdays"] },
    }),
    addWorkingDays: F.number("Add working days", 10, {
      min: -3650,
      max: 3650,
      step: 1,
      hint: "Moves forward or backward from From, skipping weekends and the holidays above. Zero keeps From.",
      visibleWhen: { field: "mode", is: ["workdays"] },
    }),
  },
  presets: [
    {
      slug: "countdown-timer",
      alsoIn: [],
      name: "Countdown",
      description:
        "See the days, hours, minutes and seconds from now to a target date, or since it passed.",
      category: "utilities",
      keywords: ["countdown", "time until", "days until", "event countdown", "time since"],
      locked: { mode: "countdown" },
      copy: {
        example: "now → 2027-01-01T00:00 → 24d 12h 0m 0s remaining",
        howTo: [
          "Enter the target date and time in local time",
          "Read the remaining days, hours, minutes and seconds",
          "Check the working-day count and target time zone below",
        ],
        faq: [
          {
            q: "Does the counter keep ticking by itself?",
            a: "No. This is a compute page, not a timer: it takes one snapshot when it runs and updates when a field changes or the page reloads. The result shows whole seconds.",
          },
          {
            q: "What happens after the target has passed?",
            a: "The same readout switches to elapsed time since the target, so a milestone still gives a useful answer. Past targets are labelled Elapsed.",
          },
          {
            q: "Which time zone is the target in?",
            a: "A target without a Z or numeric offset is local time on this device. Add an offset such as +05:30 or Z to pin it to an exact instant. Local times that fall in a daylight-saving gap are rejected.",
          },
        ],
      },
    },
    {
      slug: "duration-calculator",
      alsoIn: [],
      name: "Duration Calculator",
      description:
        "Add up to three durations and read the total as human time, ISO 8601, clock time and hours.",
      category: "utilities",
      keywords: [
        "duration calculator",
        "add time",
        "time duration",
        "hours minutes",
        "iso 8601 duration",
      ],
      locked: { mode: "duration" },
      copy: {
        example: "1h 30m + 2:20:00 + 15m → 4h 5m · PT4H5M",
        howTo: [
          "Enter up to three durations in human, clock or ISO 8601 form",
          "Read the combined human total and its ISO 8601 duration",
          "Use the clock, decimal hours or minutes row for a different format",
        ],
        faq: [
          {
            q: "Which duration formats are accepted?",
            a: "Human units (1h 30m, 2d 4h, 90m), clock time (2:20:00 or 1:30) and ISO 8601 durations (PT1H30M, P2DT4H). A colon form with two parts means hours and minutes.",
          },
          {
            q: "Why can I not enter months or years?",
            a: "A calendar month or year does not have a fixed number of seconds. The calculator accepts weeks, days, hours, minutes and seconds so the total is exact.",
          },
          {
            q: "What happens to fractional seconds?",
            a: "Fractional input is added exactly and then rounded to the nearest whole second. The Seconds row shows the final integer total.",
          },
        ],
      },
    },
    {
      slug: "iso-8601-formatter",
      alsoIn: [],
      name: "ISO 8601 Formatter",
      description:
        "Format one local date and time as ISO 8601, week and ordinal dates, RFC 2822, Unix and locale text.",
      category: "utilities",
      keywords: ["iso 8601", "iso date", "rfc 3339", "ordinal date", "unix timestamp"],
      locked: { mode: "iso" },
      copy: {
        example: "2026-01-01T12:00:00 → 2026-01-01T12:00:00+05:30 · 2026-W01-4",
        howTo: [
          "Enter a local date and time, with seconds and an offset if you have them",
          "Read the UTC ISO value, local-offset value, week date, ordinal date and Unix time",
          "Copy the receipt or use a single row for an API, log or email header",
        ],
        faq: [
          {
            q: "Is the input treated as local time?",
            a: "Yes. A value without Z or a numeric offset is the local wall time on this device. Add an offset to pin the exact instant; the local-offset and locale rows then show the same instant in your zone.",
          },
          {
            q: "How are daylight-saving changes handled?",
            a: "A local time that does not exist in the spring-forward gap returns an error. An ambiguous fall-back time uses the earlier occurrence, which is what the browser Date object does. UTC and explicit offsets are unaffected.",
          },
          {
            q: "What is an ordinal date?",
            a: "An ISO 8601 ordinal date uses YYYY-DDD, where DDD is the day of the year from 001 to 366. It is useful when a day number is easier to compare than a month and day.",
          },
        ],
      },
    },
    {
      slug: "relative-time",
      alsoIn: [],
      name: "Relative Time",
      description:
        "Turn a past or future date into a natural relative phrase with the exact difference and timestamps.",
      category: "utilities",
      keywords: ["relative time", "time ago", "time from now", "human date", "date difference"],
      locked: { mode: "relative" },
      copy: {
        example: "three days before now → 3 days ago · exact -3d 0h 0m 0s",
        howTo: [
          "Enter the date and time to describe",
          "Read the natural phrase and whether it is in the past or future",
          "Use the exact difference, local timestamp and UTC value for a log",
        ],
        faq: [
          {
            q: "Does the phrase update continuously?",
            a: "No. The phrase is calculated when the page runs, so it is a fresh snapshot on load or field change rather than a ticking clock. Reload the page for a later snapshot.",
          },
          {
            q: "Which unit does the phrase choose?",
            a: "It picks the largest natural unit that stays readable: seconds, minutes, hours, days, weeks, months or years. The Exact difference row keeps the full day, hour, minute and second breakdown.",
          },
          {
            q: "Which locale is used?",
            a: "The page uses the interface locale supplied by the app, falling back to en-US if it is not available. The underlying timestamps do not depend on the locale.",
          },
        ],
      },
    },
    {
      slug: "week-number",
      alsoIn: [],
      name: "Week Number",
      description:
        "Find the ISO week number, week date, day of year, quarter and Monday-to-Sunday bounds for a date.",
      category: "utilities",
      keywords: ["week number", "iso week", "week of year", "week date", "day of year"],
      locked: { mode: "week" },
      copy: {
        example: "2026-01-01 → W01 · 2026-W01-4 · 1 January · 2025-12-29 to 2026-01-04",
        howTo: [
          "Enter the calendar date as YYYY-MM-DD",
          "Read the ISO week number, week year and weekday",
          "Use the week range to see the Monday-to-Sunday span",
        ],
        faq: [
          {
            q: "Why can the week year differ from the calendar year?",
            a: "ISO week 1 is the week containing the first Thursday of the year, so early January can belong to the previous ISO year and late December can belong to the next one. The Week year row names the correct ISO year.",
          },
          {
            q: "Why does 1 January sometimes show week 52 or 53?",
            a: "That is the ISO 8601 rule, not an error. The week containing 1 January can be the final week of the previous week year when 1 January falls on Friday, Saturday or Sunday.",
          },
          {
            q: "What is the difference between ISO week and US week numbering?",
            a: "This page uses ISO 8601 only: weeks start on Monday and week 1 contains the first Thursday. US conventions that start on Sunday and use 1 January as week 1 can give a different number.",
          },
        ],
      },
    },
    {
      slug: "working-days",
      alsoIn: [],
      name: "Working Days Calculator",
      description:
        "Count business days between two dates, skip holidays, and add or subtract working days from a start.",
      category: "utilities",
      keywords: ["working days", "business days", "weekdays", "holidays", "workday calculator"],
      locked: { mode: "workdays" },
      copy: {
        example: "1–31 December 2026 → 23 working days · 10 working days later is 15 December",
        howTo: [
          "Choose the inclusive From and To dates",
          "Optionally list holidays as YYYY-MM-DD dates",
          "Read working, weekend and calendar totals, plus the shifted date",
        ],
        faq: [
          {
            q: "Are the From and To dates included?",
            a: "Yes. Both ends count, so a single weekday is one working day and a Saturday-to-Sunday range is zero working days. The Calendar days row includes every date in the range.",
          },
          {
            q: "How are holidays handled?",
            a: "A holiday listed on a weekday inside the range is removed from the working-day count. A holiday that already falls on a weekend changes nothing. Dates outside the range are ignored.",
          },
          {
            q: "What does Add working days do?",
            a: "It starts at the earlier date and moves forward by the requested number of working days, skipping weekends and listed holidays. A negative value moves backward. Zero keeps the starting date.",
          },
        ],
      },
    },
  ],
})
