import { describe, expect, it } from "vitest"
import type { MetricBlock, NoticeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const NOW = new Date("2026-12-08T12:00:00Z")

const first = <T extends { readonly kind: string }>(
  blocks: ReadonlyArray<{ readonly kind: string }>,
  kind: T["kind"],
): T => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as T
}

const noticeOf = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block
}

describe("timestamp-converter", () => {
  it("covers both inventory rows and marks the live clock nondeterministic", () => {
    expect(meta.id).toBe("timestamp-converter")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["timestamp-converter", "Timestamp Converter", "developer"],
      ["unix-timestamp", "Unix Timestamp", "developer"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["utilities"])
    expect(meta.presets[1]?.defaults?.input).toBe("now")
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults at a fixed now", () => {
    const results = runPresetDefaults(definition, { now: NOW })
    expect(results).toHaveLength(2)
    expect(results[0]?.primaryText).toBe("1700000000")
    expect(first<MetricBlock>(results[0]?.blocks ?? [], "metric").caption).toContain(
      "1700000000000 ms · 2023-11-14T22:13:20.000Z",
    )
    expect(results[1]?.primaryText).toBe(String(NOW.getTime() / 1000))
    expect(first<MetricBlock>(results[1]?.blocks ?? [], "metric").caption).toContain(
      "This device's clock",
    )
  })

  it("reads seconds, milliseconds and ISO dates to the same instant", () => {
    const seconds = computeWith(definition, { input: "1700000000", unit: "auto" })
    const milliseconds = computeWith(definition, { input: "1700000000000", unit: "auto" })
    const iso = computeWith(definition, { input: "2023-11-14T22:13:20Z", unit: "auto" })
    expect(seconds.primaryText).toBe("1700000000")
    expect(milliseconds.primaryText).toBe("1700000000")
    expect(iso.primaryText).toBe("1700000000")
    expect(first<StatsBlock>(seconds.blocks, "stats").items).toContainEqual({
      label: "ISO 8601 (UTC)",
      value: "2023-11-14T22:13:20.000Z",
    })
    expect(first<StatsBlock>(seconds.blocks, "stats").items).toContainEqual({
      label: "Weekday (UTC)",
      value: "Tuesday",
    })
  })

  it("honours an explicit numeric unit", () => {
    const result = computeWith(definition, { input: "1700000000", unit: "milliseconds" })
    expect(result.primaryText).toBe("1700000")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "Milliseconds",
      value: "1700000000",
    })
  })

  it("handles the epoch, negative values and dates without a time", () => {
    const epoch = computeWith(definition, { input: "0" })
    expect(epoch.primaryText).toBe("0")
    expect(first<StatsBlock>(epoch.blocks, "stats").items).toContainEqual({
      label: "ISO 8601 (UTC)",
      value: "1970-01-01T00:00:00.000Z",
    })
    const negative = computeWith(definition, { input: "-1", unit: "seconds" })
    expect(negative.primaryText).toBe("-1")
    expect(first<StatsBlock>(negative.blocks, "stats").items).toContainEqual({
      label: "ISO 8601 (UTC)",
      value: "1969-12-31T23:59:59.000Z",
    })
    const date = computeWith(definition, { input: "2026-12-08T00:00:00Z" })
    expect(first<TableBlock>(date.blocks, "table").rows[0]?.[1]).toBe("1796688000")
  })

  it("shows the same instant in the requested zone labels", () => {
    const utc = computeWith(definition, { input: "1700000000", zone: "utc" })
    const stats = first<StatsBlock>(utc.blocks, "stats")
    expect(stats.items.map((item) => item.label)).toContain("UTC")
    const table = first<TableBlock>(utc.blocks, "table")
    expect(table.rows.find((row) => row[0] === "RFC 2822 (UTC)")?.[1]).toBe(
      "Tue, 14 Nov 2023 22:13:20 GMT",
    )
  })

  it("returns notices for blank, unreadable and out-of-range input", () => {
    expect(noticeOf(computeWith(definition, { input: "   " })).title).toBe(
      "Check the timestamp or date.",
    )
    expect(noticeOf(computeWith(definition, { input: "not a date" })).title).toBe(
      "Check the timestamp or date.",
    )
    expect(
      noticeOf(computeWith(definition, { input: "99999999999999999999", unit: "seconds" })).title,
    ).toBe("Check the timestamp or date.")
  })
})
