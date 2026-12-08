import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "1700000000"

const textOption = (value: string | undefined, fallback: string): string =>
  value === undefined || value.trim().length === 0 ? fallback : value

const isUnit = (value: string | undefined): value is "auto" | "seconds" | "milliseconds" =>
  value === "auto" || value === "seconds" || value === "milliseconds"

/**
 * The Unix Timestamp page starts at "now" and therefore reads ctx.now, so the
 * whole implementation is marked nondeterministic and the host computes both
 * pages after mount. The fixed default on Timestamp Converter still makes its
 * result reproducible for tests and shared links.
 */
export const meta = defineMeta({
  id: "timestamp-converter",
  kind: "compute",
  layout: "form",
  icon: "clock",
  output: "text",
  nondeterministic: true,
  fields: {
    input: F.text("Timestamp or date", SAMPLE, {
      mono: true,
      hint: "A Unix timestamp in seconds or milliseconds, an ISO 8601 date, or the word now.",
      placeholder: "1700000000, 1700000000000, 2026-12-08T12:00:00Z or now",
    }),
    unit: F.choice(
      "Numeric unit",
      "auto",
      [
        ["auto", "Detect"],
        ["seconds", "Seconds"],
        ["milliseconds", "Milliseconds"],
      ],
      {
        control: "segmented",
        hint: "Detect uses ten digits for seconds and thirteen for milliseconds; use an explicit unit when unsure.",
      },
    ),
    zone: F.choice(
      "Show local time in",
      "local",
      [
        ["local", "This device"],
        ["utc", "UTC"],
      ],
      { control: "segmented" },
    ),
  },
  presets: [
    {
      slug: "timestamp-converter",
      name: "Timestamp Converter",
      description:
        "Convert a Unix timestamp or ISO date into UTC, your local time, milliseconds and a readable weekday.",
      category: "developer",
      alsoIn: ["utilities"],
      keywords: [
        "timestamp converter",
        "unix timestamp",
        "epoch converter",
        "convert timestamp to date",
        "iso 8601",
      ],
      defaults: { input: SAMPLE, unit: "auto", zone: "local" },
      copy: {
        example: "1700000000 → 2023-11-14T22:13:20Z, a Tuesday",
        howTo: [
          "Paste a Unix timestamp in seconds or milliseconds, or an ISO date",
          "Leave Detect on unless the unit is ambiguous",
          "Read the UTC and local forms, then copy the one you need",
        ],
        faq: [
          {
            q: "Is a timestamp in seconds or milliseconds?",
            a: "Both are accepted. Auto-detect treats ten digits as seconds and thirteen as milliseconds, which covers the usual Unix range. If you have a negative timestamp or a non-standard width, choose the unit explicitly.",
          },
          {
            q: "Why is my local time different from UTC?",
            a: "Unix time is an instant, not a time zone. UTC shows that instant on the prime meridian; This device applies the browser's current offset, including daylight saving. The two lines describe the same moment.",
          },
          {
            q: "Does a date without an offset use UTC?",
            a: "A date-time such as 2026-12-08T12:00 is read in this device's local zone, following the JavaScript Date rules. Add Z or a numeric offset when the instant must be exact in every location.",
          },
        ],
      },
    },
    {
      slug: "unix-timestamp",
      name: "Unix Timestamp",
      description:
        "See the current Unix time in seconds and milliseconds, with the matching UTC date and local clock.",
      category: "developer",
      keywords: [
        "unix timestamp now",
        "current unix time",
        "epoch now",
        "timestamp today",
        "unix time",
      ],
      defaults: { input: "now", unit: "auto", zone: "local" },
      copy: {
        example: "now → the current second, its milliseconds and the UTC date",
        howTo: [
          "Open the page; now is the default input",
          "Read the current seconds and milliseconds",
          "Type a fixed timestamp or date when you need a conversion instead",
        ],
        faq: [
          {
            q: "Does the clock keep ticking?",
            a: "No. The value is captured when the page computes and changes when a field changes or the page reloads. For a live counter, use a timer page; this one is a snapshot of the current instant.",
          },
          {
            q: "What exactly is Unix time?",
            a: "The number of seconds since 1970-01-01T00:00:00Z, ignoring leap seconds. Milliseconds multiply that count by 1,000. Negative values reach back before 1970.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => ({
    input: textOption(
      options["input"],
      legacySlug === "unix-timestamp" || options["now"] === "true" ? "now" : SAMPLE,
    ),
    unit: isUnit(options["unit"]) ? options["unit"] : "auto",
    zone: options["zone"] === "utc" ? "utc" : "local",
  }),
})
