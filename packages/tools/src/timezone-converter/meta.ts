import { F, defineMeta } from "@liteutils/toolkit"

const SOURCE_ZONES = ["UTC", "America/New_York", "Europe/Berlin", "Asia/Tokyo", "local"] as const

const sourceZoneOf = (value: string | undefined): (typeof SOURCE_ZONES)[number] => {
  if (value !== undefined && (SOURCE_ZONES as ReadonlyArray<string>).includes(value)) {
    return value as (typeof SOURCE_ZONES)[number]
  }
  return "UTC"
}

export const meta = defineMeta({
  id: "timezone-converter",
  kind: "compute",
  layout: "form",
  icon: "clock",
  output: "text",
  fields: {
    date: F.text("Date", "2026-01-15", {
      placeholder: "YYYY-MM-DD",
      hint: "The calendar date at the source.",
    }),
    time: F.text("Time", "15:00", {
      placeholder: "HH:mm",
      hint: "24-hour clock.",
    }),
    sourceZone: F.choice(
      "Time written in",
      "UTC",
      [
        ["UTC", "UTC"],
        ["America/New_York", "New York"],
        ["Europe/Berlin", "Berlin"],
        ["Asia/Tokyo", "Tokyo"],
        ["local", "This device"],
      ],
      { control: "select" },
    ),
    zones: F.text("Extra zones", "", {
      placeholder: "America/Chicago, Asia/Kolkata",
      hint: "Optional comma-separated IANA zones added to the table.",
    }),
  },
  presets: [
    {
      slug: "timezone-converter",
      name: "Time Zone Converter",
      description:
        "Compare one instant across UTC, New York, Berlin, Tokyo and any IANA zones you add.",
      category: "utilities",
      keywords: ["time zone converter", "world clock", "time difference", "utc", "meeting planner"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "15:00 UTC → 10:00 New York, 16:00 Berlin, 00:00 next day in Tokyo",
        howTo: [
          "Enter the date and 24-hour time",
          "Say which zone the time is written in",
          "Add extra IANA zones to grow the comparison table",
        ],
        faq: [
          {
            q: "Does it handle daylight saving?",
            a: "Yes. The browser's IANA time zone database supplies the offsets, including daylight-saving changes. A time that does not exist in a zone gets a notice.",
          },
          {
            q: "Which zone names can I add?",
            a: "Use IANA names such as America/Chicago or Asia/Kolkata. Abbreviations like CST are ambiguous and are not accepted.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    date:
      options["date"] === undefined || options["date"].trim().length === 0
        ? "2026-01-15"
        : options["date"],
    time:
      options["time"] === undefined || options["time"].trim().length === 0
        ? "15:00"
        : options["time"],
    sourceZone: sourceZoneOf(options["sourceZone"]),
    zones: options["zones"] ?? "",
  }),
})
