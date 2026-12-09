import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

const rowFor = (table: TableBlock, label: string): string =>
  table.rows.find((row) => row[0] === label)?.[1] ?? ""

describe("timezone-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toContain("2026-01-15 15:00")
    expect(metricOf(result.blocks).label).toBe("Source instant")
    expect(metricOf(result.blocks).value).toContain("2026-01-15 15:00")
    const table = tableOf(result.blocks)
    expect(rowFor(table, "UTC")).toContain("2026-01-15 15:00")
    expect(rowFor(table, "New York")).toContain("2026-01-15 10:00")
    expect(rowFor(table, "Berlin")).toContain("2026-01-15 16:00")
    expect(rowFor(table, "Tokyo")).toContain("2026-01-16 00:00")
  })

  it("reads a New York wall time and converts it to UTC", () => {
    const result = computeWith(definition, {
      date: "2026-01-15",
      time: "10:00",
      sourceZone: "America/New_York",
    })

    expect(result.primaryText).toContain("2026-01-15 10:00")
    expect(rowFor(tableOf(result.blocks), "UTC")).toContain("2026-01-15 15:00")
  })

  it("adds extra IANA zones once", () => {
    const result = computeWith(definition, {
      zones: "Asia/Kolkata, Asia/Kolkata, Europe/London",
    })
    const table = tableOf(result.blocks)

    expect(rowFor(table, "Asia/Kolkata")).toContain("2026-01-15 20:30")
    expect(rowFor(table, "Europe/London")).toContain("2026-01-15 15:00")
    expect(table.rows.filter((row) => row[0] === "Asia/Kolkata")).toHaveLength(1)
  })

  it("returns a notice for a daylight-saving gap", () => {
    const result = computeWith(definition, {
      date: "2026-03-08",
      time: "02:30",
      sourceZone: "America/New_York",
    })

    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the date and time.",
    })
    expect(result.blocks[0]).toMatchObject({
      body: expect.stringContaining("daylight-saving"),
    })
  })

  it("returns a notice for a bad date, time or zone", () => {
    expect(computeWith(definition, { date: "2026-02-30" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
    })
    expect(computeWith(definition, { time: "25:00" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
    })
    expect(computeWith(definition, { zones: "Mars/Olympus" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: '"Mars/Olympus" is not a known IANA time zone.',
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("timezone-converter has no legacyOptions")

    expect(legacyOptions({}, "timezone-converter")).toEqual({
      date: "2026-01-15",
      time: "15:00",
      sourceZone: "UTC",
      zones: "",
    })
    expect(
      legacyOptions(
        {
          date: "2026-07-04",
          time: "09:30",
          sourceZone: "Asia/Tokyo",
          zones: "Europe/London",
        },
        "timezone-converter",
      ),
    ).toEqual({
      date: "2026-07-04",
      time: "09:30",
      sourceZone: "Asia/Tokyo",
      zones: "Europe/London",
    })
    expect(legacyOptions({ sourceZone: "bogus" }, "timezone-converter")).toEqual({
      date: "2026-01-15",
      time: "15:00",
      sourceZone: "UTC",
      zones: "",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "timezone-converter",
      name: "Time Zone Converter",
      category: "utilities",
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.date).toMatchObject({ type: "text", default: "2026-01-15" })
    expect(meta.fields.time).toMatchObject({ type: "text", default: "15:00" })
    expect(meta.fields.sourceZone).toMatchObject({ type: "choice", default: "UTC" })
    expect(meta.fields.zones).toMatchObject({ type: "text", default: "" })

    expect(meta.presets[1]).toMatchObject({
      slug: "world-clock",
      name: "World Clock",
      category: "utilities",
      locked: { mode: "world" },
    })
    expect(meta.presets[1]?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("shows twelve city clocks for the chosen moment", () => {
    const results = runPresetDefaults(definition)
    const result = results[1]
    if (result === undefined) throw new Error("the World Clock preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "UTC time",
      value: expect.stringContaining("2026-01-15 15:00"),
    })
    const table = tableOf(result.blocks)
    expect(table.title).toBe("Twelve world clocks")
    expect(table.rows).toHaveLength(12)
    expect(rowFor(table, "Los Angeles")).toContain("2026-01-15 07:00")
    expect(rowFor(table, "London")).toContain("2026-01-15 15:00")
    expect(rowFor(table, "Sydney")).toContain("2026-01-16 02:00")
  })

  it("uses the chosen source zone for the world clock grid", () => {
    const result = computeWith(definition, {
      mode: "world",
      date: "2026-07-04",
      time: "09:30",
      sourceZone: "Asia/Tokyo",
    })
    const table = tableOf(result.blocks)
    expect(rowFor(table, "UTC")).toContain("2026-07-04 00:30")
    expect(rowFor(table, "Los Angeles")).toContain("2026-07-03 17:30")
  })
})
