import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const NOW = new Date(2026, 11, 7, 12, 0, 0)

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const statValue = (stats: StatsBlock, label: string): string =>
  stats.items.find((item) => item.label === label)?.value ?? ""

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block as NoticeBlock
}

/** Node reads `TZ` for every new Date, so a scoped change is safe and restorable. */
const withTimeZone = <T>(timeZone: string, run: () => T): T => {
  const previous = process.env.TZ
  process.env.TZ = timeZone
  try {
    return run()
  } finally {
    if (previous === undefined) delete process.env.TZ
    else process.env.TZ = previous
  }
}

const ISO_BASE = {
  mode: "iso" as const,
  countdownTarget: "2027-01-01T00:00",
  duration1: "1h 30m",
  duration2: "2:20:00",
  duration3: "15m",
  isoInput: "2026-01-01T12:00:00Z",
  relativeInput: "2026-12-01T09:00",
  weekDate: "2026-12-07",
  workStart: "2026-12-01",
  workEnd: "2026-12-31",
  holidays: "",
  addWorkingDays: 10,
}

describe("date-tools", () => {
  it("ships the six inventory presets, exact names, categories and empty alsoIn", () => {
    expect(definition.meta).toBe(meta)
    expect(meta).toMatchObject({
      id: "date-tools",
      kind: "compute",
      layout: "form",
      icon: "clock",
      output: "text",
      nondeterministic: true,
    })
    expect(meta.presets).toHaveLength(6)
    expect(
      meta.presets.map((preset) => ({
        slug: preset.slug,
        name: preset.name,
        category: preset.category,
        alsoIn: preset.alsoIn ?? [],
        locked: preset.locked,
      })),
    ).toEqual([
      {
        slug: "countdown-timer",
        name: "Countdown",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "countdown" },
      },
      {
        slug: "duration-calculator",
        name: "Duration Calculator",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "duration" },
      },
      {
        slug: "iso-8601-formatter",
        name: "ISO 8601 Formatter",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "iso" },
      },
      {
        slug: "relative-time",
        name: "Relative Time",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "relative" },
      },
      {
        slug: "week-number",
        name: "Week Number",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "week" },
      },
      {
        slug: "working-days",
        name: "Working Days Calculator",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "workdays" },
      },
    ])

    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })

  it("produces a default answer for every preset with an injected clock", () => {
    const results = withTimeZone("UTC", () =>
      runPresetDefaults(definition, {
        now: new Date(2026, 11, 7, 12, 0, 0),
        locale: "en-US",
      }),
    )
    expect(results).toHaveLength(6)
    expect(results[0]?.primaryText).toBe("24d 12h 0m 0s")
    expect(results[1]?.primaryText).toBe("4h 5m")
    expect(results[2]?.primaryText).toBe("2026-01-01T12:00:00Z")
    expect(results[3]?.primaryText).toBe("6 days ago")
    expect(results[4]?.primaryText).toBe("2026-W50-1")
    expect(results[5]?.primaryText).toBe("23 working days")
  })

  it("keeps every mode-specific field hidden behind its locked mode", () => {
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "countdown" })
    expect(meta.fields.countdownTarget).toMatchObject({
      type: "text",
      default: "2027-01-01T00:00",
      visibleWhen: { field: "mode", is: ["countdown"] },
    })
    expect(meta.fields.duration1).toMatchObject({
      type: "text",
      default: "1h 30m",
      visibleWhen: { field: "mode", is: ["duration"] },
    })
    expect(meta.fields.duration2).toMatchObject({ type: "text", default: "2:20:00" })
    expect(meta.fields.duration3).toMatchObject({ type: "text", default: "15m" })
    expect(meta.fields.isoInput).toMatchObject({
      type: "text",
      default: "2026-01-01T12:00:00",
      visibleWhen: { field: "mode", is: ["iso"] },
    })
    expect(meta.fields.relativeInput).toMatchObject({
      type: "text",
      default: "2026-12-01T09:00",
      visibleWhen: { field: "mode", is: ["relative"] },
    })
    expect(meta.fields.weekDate).toMatchObject({
      type: "text",
      default: "2026-12-07",
      visibleWhen: { field: "mode", is: ["week"] },
    })
    expect(meta.fields.workStart).toMatchObject({
      type: "text",
      default: "2026-12-01",
      visibleWhen: { field: "mode", is: ["workdays"] },
    })
    expect(meta.fields.workEnd).toMatchObject({ type: "text", default: "2026-12-31" })
    expect(meta.fields.holidays).toMatchObject({
      type: "text",
      default: "",
      multiline: true,
      visibleWhen: { field: "mode", is: ["workdays"] },
    })
    expect(meta.fields.addWorkingDays).toMatchObject({
      type: "number",
      default: 10,
      min: -3650,
      max: 3650,
      step: 1,
      visibleWhen: { field: "mode", is: ["workdays"] },
    })
  })

  it("counts down to a target and shows working days", () => {
    const result = computeWith(
      definition,
      { mode: "countdown", countdownTarget: "2027-01-01T00:00" },
      { now: NOW, locale: "en-US" },
    )
    expect(result.primaryText).toBe("24d 12h 0m 0s")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Time remaining",
      value: "24d 12h 0m 0s",
    })
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "Target")).toBe("2027-01-01 00:00:00")
    expect(statValue(stats, "Weekday")).toBe("Friday")
    expect(statValue(stats, "Working days (Mon–Fri)")).toBe("20 between 2026-12-07 and 2027-01-01")
    expect(statValue(stats, "Total hours")).toBe("588.00 h")
    expect(codeOf(result.blocks).fileName).toBe("countdown.txt")
  })

  it("switches a countdown to elapsed time after the target", () => {
    const result = computeWith(
      definition,
      { mode: "countdown", countdownTarget: "2027-01-01T00:00" },
      { now: new Date(2027, 0, 2, 0, 0, 0), locale: "en-US" },
    )
    expect(result.primaryText).toBe("1d 0h 0m 0s")
    expect(metricOf(result.blocks)).toMatchObject({ label: "Elapsed", value: "1d 0h 0m 0s" })
    expect(result.blocks.at(-1)).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "The target has passed.",
    })
  })

  it("uses an explicit target offset as an exact instant", () => {
    const result = computeWith(
      definition,
      { mode: "countdown", countdownTarget: "2027-01-01T00:00:00Z" },
      { now: new Date(Date.UTC(2026, 11, 31, 12, 0, 0)), locale: "en-US" },
    )
    expect(result.primaryText).toBe("0d 12h 0m 0s")
    expect(statValue(statsOf(result.blocks), "Time zone")).toBe("Input offset +00:00")
  })

  it("counts real elapsed time across a spring-forward boundary", () => {
    const result = withTimeZone("America/New_York", () =>
      computeWith(
        definition,
        { mode: "countdown", countdownTarget: "2026-03-09T00:00" },
        {
          now: new Date(2026, 2, 8, 0, 0, 0),
          locale: "en-US",
        },
      ),
    )
    expect(result.primaryText).toBe("0d 23h 0m 0s")
    expect(statValue(statsOf(result.blocks), "Working days (Mon–Fri)")).toBe(
      "1 between 2026-03-08 and 2026-03-09",
    )
  })

  it("returns a notice for an impossible countdown target", () => {
    const result = computeWith(
      definition,
      { mode: "countdown", countdownTarget: "2027-02-30" },
      { now: NOW },
    )
    expect(noticeOf(result.blocks)).toMatchObject({
      tone: "error",
      title: "Check the target date and time.",
      body: "The target date and time is not a real calendar date.",
    })
  })

  it("adds mixed duration formats into every output", () => {
    const result = computeWith(
      definition,
      {
        mode: "duration",
        duration1: "2d 4h",
        duration2: "PT30M",
        duration3: "15m",
      },
      { now: NOW },
    )
    expect(result.primaryText).toBe("2d 4h 45m")
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "ISO 8601")).toBe("P2DT4H45M")
    expect(statValue(stats, "Clock")).toBe("52:45:00")
    expect(statValue(stats, "Hours (decimal)")).toBe("52.75 h")
    expect(statValue(stats, "Minutes")).toBe("3165 min")
    expect(statValue(stats, "Seconds")).toBe("189,900")
  })

  it("accepts two-part clock time and fractional human units", () => {
    const clock = computeWith(
      definition,
      { mode: "duration", duration1: "1:30", duration2: "", duration3: "" },
      { now: NOW },
    )
    expect(clock.primaryText).toBe("1h 30m")
    const fractional = computeWith(
      definition,
      { mode: "duration", duration1: "1.5h", duration2: "", duration3: "" },
      { now: NOW },
    )
    expect(fractional.primaryText).toBe("1h 30m")
  })

  it("formats a zero duration and a duration over one day", () => {
    const zero = computeWith(
      definition,
      { mode: "duration", duration1: "0s", duration2: "", duration3: "" },
      { now: NOW },
    )
    expect(zero.primaryText).toBe("0s")
    expect(statValue(statsOf(zero.blocks), "ISO 8601")).toBe("PT0S")
    expect(statValue(statsOf(zero.blocks), "Clock")).toBe("0:00:00")

    const day = computeWith(
      definition,
      { mode: "duration", duration1: "P1D", duration2: "", duration3: "" },
      { now: NOW },
    )
    expect(day.primaryText).toBe("1d")
    expect(statValue(statsOf(day.blocks), "ISO 8601")).toBe("P1D")
    expect(statValue(statsOf(day.blocks), "Clock")).toBe("24:00:00")
  })

  it("rejects unknown, negative, clock-invalid, month and oversized durations", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      ["1x", /needs a unit/u],
      ["-1h", /cannot be negative/u],
      ["1:75", /not a valid clock duration/u],
      ["P1M", /years or calendar months/u],
      ["P1Y", /years or calendar months/u],
      ["PT", /at least one week/u],
      ["999999999h", /100-year calculator limit/u],
    ]
    for (const [duration1, pattern] of cases) {
      const result = computeWith(
        definition,
        { mode: "duration", duration1, duration2: "", duration3: "" },
        { now: NOW },
      )
      expect(noticeOf(result.blocks).body, duration1).toMatch(pattern)
    }
  })

  it("returns a notice when every duration box is empty", () => {
    const result = computeWith(
      definition,
      { mode: "duration", duration1: "", duration2: " ", duration3: "" },
      { now: NOW },
    )
    expect(noticeOf(result.blocks)).toMatchObject({
      tone: "error",
      title: "Add at least one duration.",
      body: "Enter forms such as 1h 30m, 90m, 2:20:00 or PT1H30M.",
    })
  })

  it("formats UTC, local offset, week, ordinal, RFC, Unix and locale values", () => {
    const result = withTimeZone("UTC", () =>
      computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2026-01-01T12:00:00Z" },
        { now: NOW, locale: "en-US" },
      ),
    )
    expect(result.primaryText).toBe("2026-01-01T12:00:00Z")
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "ISO 8601 (UTC)")).toBe("2026-01-01T12:00:00.000Z")
    expect(statValue(stats, "ISO 8601 (local offset)")).toBe("2026-01-01T12:00:00Z")
    expect(statValue(stats, "Date only")).toBe("2026-01-01")
    expect(statValue(stats, "ISO week date")).toBe("2026-W01-4")
    expect(statValue(stats, "Ordinal date")).toBe("2026-001")
    expect(statValue(stats, "RFC 2822 / HTTP")).toBe("Thu, 01 Jan 2026 12:00:00 GMT")
    expect(statValue(stats, "Unix seconds")).toBe("1767268800")
    expect(statValue(stats, "Unix milliseconds")).toBe("1767268800000")
    expect(statValue(stats, "Locale")).toBe("Jan 1, 2026, 12:00:00 PM")
    expect(statValue(stats, "Local zone")).toBe("UTC (+00:00)")
    expect(codeOf(result.blocks).fileName).toBe("iso-8601.txt")
  })

  it("converts an explicit offset into local time in the local zone", () => {
    const result = withTimeZone("America/New_York", () =>
      computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2026-01-01T12:00:00Z" },
        { now: NOW, locale: "en-US" },
      ),
    )
    expect(result.primaryText).toBe("2026-01-01T07:00:00-05:00")
    expect(statValue(statsOf(result.blocks), "ISO 8601 (UTC)")).toBe("2026-01-01T12:00:00.000Z")
    expect(statValue(statsOf(result.blocks), "Local zone")).toBe("America/New_York (-05:00)")
  })

  it("parses an input offset without using the local zone", () => {
    const result = withTimeZone("UTC", () =>
      computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2026-01-01T12:00:00+05:30" },
        { now: NOW, locale: "en-US" },
      ),
    )
    expect(statValue(statsOf(result.blocks), "ISO 8601 (UTC)")).toBe("2026-01-01T06:30:00.000Z")
    expect(statValue(statsOf(result.blocks), "Unix seconds")).toBe("1767249000")
  })

  it("accepts a leap day and formats a local date at midnight", () => {
    const result = withTimeZone("UTC", () =>
      computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2024-02-29" },
        { now: NOW, locale: "en-US" },
      ),
    )
    expect(result.primaryText).toBe("2024-02-29T00:00:00Z")
    expect(statValue(statsOf(result.blocks), "ISO week date")).toBe("2024-W09-4")
    expect(statValue(statsOf(result.blocks), "Ordinal date")).toBe("2024-060")
  })

  it("rejects a daylight-saving gap and resolves an ambiguous time to the earlier offset", () => {
    withTimeZone("America/New_York", () => {
      const gap = computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2026-03-08T02:30" },
        { now: NOW, locale: "en-US" },
      )
      expect(noticeOf(gap.blocks)).toMatchObject({
        tone: "error",
        title: "Check the date and time.",
      })
      expect(noticeOf(gap.blocks).body).toContain("daylight-saving")

      const repeated = computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2026-11-01T01:30" },
        { now: NOW, locale: "en-US" },
      )
      expect(repeated.primaryText).toBe("2026-11-01T01:30:00-04:00")
    })
  })

  it("rejects impossible dates, bad times and bad offsets", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      ["2026-02-30", /real calendar date/u],
      ["2026-13-01", /invalid month/u],
      ["2026-00-10", /invalid month/u],
      ["2026-01-01T25:00", /invalid time/u],
      ["2026-01-01T12:60", /invalid time/u],
      ["2026-01-01T12:00:00+25:00", /invalid UTC offset/u],
      ["2026-01-01T12:00:00+14:30", /invalid UTC offset/u],
      ["01/02/2026", /must use YYYY-MM-DD/u],
    ]
    for (const [isoInput, pattern] of cases) {
      const result = computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput },
        { now: NOW, locale: "en-US" },
      )
      expect(noticeOf(result.blocks).body, isoInput).toMatch(pattern)
    }
  })

  it("uses the requested locale for the human timestamp", () => {
    const result = withTimeZone("UTC", () =>
      computeWith(
        definition,
        { ...ISO_BASE, mode: "iso", isoInput: "2026-01-01T12:00:00Z" },
        { now: NOW, locale: "de-DE" },
      ),
    )
    const locale = statValue(statsOf(result.blocks), "Locale")
    expect(locale).toContain("2026")
    expect(locale).not.toBe("Jan 1, 2026, 12:00:00 PM")
  })

  it("describes a past, future and current target in natural language", () => {
    const past = computeWith(
      definition,
      { ...ISO_BASE, mode: "relative", relativeInput: "2026-12-04T12:00" },
      { now: NOW, locale: "en-US" },
    )
    expect(past.primaryText).toBe("3 days ago")
    const pastStats = statsOf(past.blocks)
    expect(statValue(pastStats, "Direction")).toBe("Past")
    expect(statValue(pastStats, "Exact difference")).toBe("-3d")
    expect(statValue(pastStats, "Total hours")).toBe("72.00 h")

    const future = computeWith(
      definition,
      { ...ISO_BASE, mode: "relative", relativeInput: "2026-12-07T14:00" },
      { now: NOW, locale: "en-US" },
    )
    expect(future.primaryText).toBe("in 2 hours")

    const current = computeWith(
      definition,
      { ...ISO_BASE, mode: "relative", relativeInput: "2026-12-07T12:00" },
      { now: NOW, locale: "en-US" },
    )
    expect(current.primaryText).toBe("now")
    expect(statValue(statsOf(current.blocks), "Exact difference")).toBe("0s")
  })

  it("keeps sub-minute relative values in seconds and respects a locale", () => {
    const soon = computeWith(
      definition,
      { ...ISO_BASE, mode: "relative", relativeInput: "2026-12-07T12:00:45" },
      { now: NOW, locale: "en-US" },
    )
    expect(soon.primaryText).toBe("in 45 seconds")

    const german = computeWith(
      definition,
      { ...ISO_BASE, mode: "relative", relativeInput: "2026-12-07T14:00" },
      { now: NOW, locale: "de-DE" },
    )
    expect(german.primaryText).toContain("2")
    expect(german.primaryText).not.toBe("in 2 hours")
  })

  it("returns a notice for an impossible relative date", () => {
    const result = computeWith(
      definition,
      { ...ISO_BASE, mode: "relative", relativeInput: "2026-02-30T09:00" },
      { now: NOW },
    )
    expect(noticeOf(result.blocks)).toMatchObject({
      tone: "error",
      title: "Check the date and time.",
    })
  })

  it("finds the ISO week, range and day of the year for the default date", () => {
    const result = computeWith(
      definition,
      { ...ISO_BASE, mode: "week", weekDate: "2026-12-07" },
      { now: NOW, locale: "en-US" },
    )
    expect(result.primaryText).toBe("2026-W50-1")
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "ISO week")).toBe("W50")
    expect(statValue(stats, "Week year")).toBe("2026")
    expect(statValue(stats, "Weekday")).toBe("Monday")
    expect(statValue(stats, "Day of year")).toBe("341 of 365")
    expect(statValue(stats, "Weeks in ISO year")).toBe("53")
    expect(statValue(stats, "Quarter")).toBe("Q4")
    expect(statValue(stats, "Week range")).toBe("2026-12-07 → 2026-12-13 (Mon–Sun)")
  })

  it("handles ISO week-year boundaries and leap days", () => {
    const january = computeWith(
      definition,
      { ...ISO_BASE, mode: "week", weekDate: "2026-01-01" },
      { now: NOW, locale: "en-US" },
    )
    expect(january.primaryText).toBe("2026-W01-4")
    expect(statValue(statsOf(january.blocks), "Week range")).toBe(
      "2025-12-29 → 2026-01-04 (Mon–Sun)",
    )

    const oldYear = computeWith(
      definition,
      { ...ISO_BASE, mode: "week", weekDate: "2021-01-01" },
      { now: NOW, locale: "en-US" },
    )
    expect(oldYear.primaryText).toBe("2020-W53-5")
    expect(statValue(statsOf(oldYear.blocks), "Week year")).toBe("2020")

    const nextYear = computeWith(
      definition,
      { ...ISO_BASE, mode: "week", weekDate: "2024-12-30" },
      { now: NOW, locale: "en-US" },
    )
    expect(nextYear.primaryText).toBe("2025-W01-1")
    expect(statValue(statsOf(nextYear.blocks), "Week year")).toBe("2025")

    const leap = computeWith(
      definition,
      { ...ISO_BASE, mode: "week", weekDate: "2024-02-29" },
      { now: NOW, locale: "en-US" },
    )
    expect(leap.primaryText).toBe("2024-W09-4")
    expect(statValue(statsOf(leap.blocks), "Day of year")).toBe("60 of 366")
  })

  it("rejects an impossible week date", () => {
    const result = computeWith(
      definition,
      { ...ISO_BASE, mode: "week", weekDate: "2023-02-29" },
      { now: NOW },
    )
    expect(noticeOf(result.blocks)).toMatchObject({
      tone: "error",
      title: "Check the week date.",
      body: "The week date is not a real calendar date.",
    })
  })

  it("counts inclusive working days, weekends and a shifted date", () => {
    const result = computeWith(
      definition,
      { ...ISO_BASE, mode: "workdays" },
      { now: NOW, locale: "en-US" },
    )
    expect(result.primaryText).toBe("23 working days")
    const stats = statsOf(result.blocks)
    expect(statValue(stats, "Calendar days")).toBe("31 days")
    expect(statValue(stats, "Weekend days")).toBe("8 days")
    expect(statValue(stats, "Holidays skipped")).toBe("0")
    expect(statValue(stats, "Add 10 working days")).toBe("2026-12-15 (Tuesday)")
    expect(codeOf(result.blocks).fileName).toBe("working-days.txt")
  })

  it("treats a single weekday as one day and a weekend as zero", () => {
    const weekday = computeWith(
      definition,
      { ...ISO_BASE, mode: "workdays", workStart: "2026-12-07", workEnd: "2026-12-07" },
      { now: NOW, locale: "en-US" },
    )
    expect(weekday.primaryText).toBe("1 working day")
    expect(statValue(statsOf(weekday.blocks), "Calendar days")).toBe("1 day")

    const weekend = computeWith(
      definition,
      { ...ISO_BASE, mode: "workdays", workStart: "2026-12-05", workEnd: "2026-12-06" },
      { now: NOW, locale: "en-US" },
    )
    expect(weekend.primaryText).toBe("0 working days")
    expect(statValue(statsOf(weekend.blocks), "Weekend days")).toBe("2 days")
  })

  it("swaps a reversed range and labels it", () => {
    const result = computeWith(
      definition,
      {
        ...ISO_BASE,
        mode: "workdays",
        workStart: "2026-12-31",
        workEnd: "2026-12-01",
      },
      { now: NOW, locale: "en-US" },
    )
    expect(result.primaryText).toBe("23 working days")
    expect(result.blocks.at(-1)).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Dates reversed.",
    })
  })

  it("skips weekday holidays and ignores weekend holidays", () => {
    const result = computeWith(
      definition,
      {
        ...ISO_BASE,
        mode: "workdays",
        holidays: "2026-12-25, 2026-12-26",
      },
      { now: NOW, locale: "en-US" },
    )
    expect(result.primaryText).toBe("22 working days")
    expect(statValue(statsOf(result.blocks), "Holidays skipped")).toBe("1 of 2 in range")
    expect(statValue(statsOf(result.blocks), "Weekdays before holidays")).toBe("23 days")
  })

  it("shifts forward and backward while skipping holidays", () => {
    const forward = computeWith(
      definition,
      {
        ...ISO_BASE,
        mode: "workdays",
        workStart: "2026-12-24",
        workEnd: "2026-12-31",
        holidays: "2026-12-25",
        addWorkingDays: 1,
      },
      { now: NOW, locale: "en-US" },
    )
    expect(statValue(statsOf(forward.blocks), "Add 1 working day")).toBe("2026-12-28 (Monday)")

    const backward = computeWith(
      definition,
      {
        ...ISO_BASE,
        mode: "workdays",
        workStart: "2026-12-01",
        workEnd: "2026-12-31",
        addWorkingDays: -1,
      },
      { now: NOW, locale: "en-US" },
    )
    expect(statValue(statsOf(backward.blocks), "Subtract 1 working day")).toBe(
      "2026-11-30 (Monday)",
    )
  })

  it("counts weekdays across a leap-day range", () => {
    const result = computeWith(
      definition,
      {
        ...ISO_BASE,
        mode: "workdays",
        workStart: "2024-02-28",
        workEnd: "2024-03-01",
        addWorkingDays: 0,
      },
      { now: NOW, locale: "en-US" },
    )
    expect(result.primaryText).toBe("3 working days")
    expect(statValue(statsOf(result.blocks), "Calendar days")).toBe("3 days")
    expect(statValue(statsOf(result.blocks), "Starting date")).toBe("2024-02-28 (Wednesday)")
  })

  it("rejects an impossible holiday and a fractional shift", () => {
    const holiday = computeWith(
      definition,
      { ...ISO_BASE, mode: "workdays", holidays: "2026-02-30" },
      { now: NOW },
    )
    expect(noticeOf(holiday.blocks).body).toBe(
      'The holiday "2026-02-30" is not a real calendar date.',
    )

    const fractional = computeWith(
      definition,
      { ...ISO_BASE, mode: "workdays", addWorkingDays: 1.5 },
      { now: NOW },
    )
    expect(noticeOf(fractional.blocks).body).toBe("Add working days must be a whole number.")
  })
})
