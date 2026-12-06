import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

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

describe("date-difference", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("31 days")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Total days",
      value: "31 days",
      caption: "2026-01-01 → 2026-02-01",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Calendar", value: "0 years, 1 month, 0 days" },
      { label: "Weeks", value: "4 weeks, 3 days" },
      { label: "Business days", value: "21 days" },
    ])
  })

  it("counts a leap-day range and a same-day range", () => {
    const leap = computeWith(definition, { start: "2024-02-28", end: "2024-03-01" })
    expect(leap.primaryText).toBe("2 days")
    expect(statsOf(leap.blocks).items).toEqual([
      { label: "Calendar", value: "0 years, 0 months, 2 days" },
      { label: "Weeks", value: "0 weeks, 2 days" },
      { label: "Business days", value: "2 days" },
    ])

    const same = computeWith(definition, { start: "2026-12-06", end: "2026-12-06" })
    expect(same.primaryText).toBe("0 days")
    expect(statsOf(same.blocks).items).toEqual([
      { label: "Calendar", value: "0 years, 0 months, 0 days" },
      { label: "Weeks", value: "0 weeks, 0 days" },
      { label: "Business days", value: "0 days" },
    ])
  })

  it("labels a reversed range and keeps the difference positive", () => {
    const result = computeWith(definition, { start: "2026-02-01", end: "2026-01-01" })

    expect(result.primaryText).toBe("31 days")
    expect(metricOf(result.blocks).caption).toBe("2026-02-01 → 2026-01-01 (reversed)")
    expect(statsOf(result.blocks).items[2]).toEqual({ label: "Business days", value: "21 days" })
    expect(result.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Dates reversed.",
    })
  })

  it("omits business days when the toggle is off", () => {
    const result = computeWith(definition, { businessDays: false })

    expect(statsOf(result.blocks).items).toEqual([
      { label: "Calendar", value: "0 years, 1 month, 0 days" },
      { label: "Weeks", value: "4 weeks, 3 days" },
    ])
  })

  it("returns a notice for an empty or impossible date", () => {
    expect(computeWith(definition, { start: "" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The start date must use YYYY-MM-DD.",
    })
    expect(computeWith(definition, { end: "2026-02-30" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The end date is not a real calendar date.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("date-difference has no legacyOptions")

    expect(legacyOptions({}, "date-difference")).toEqual({
      start: "2026-01-01",
      end: "2026-02-01",
      businessDays: true,
    })
    expect(
      legacyOptions(
        { start: " 2024-02-28 ", end: " 2024-03-01 ", businessDays: "false" },
        "date-difference",
      ),
    ).toEqual({ start: "2024-02-28", end: "2024-03-01", businessDays: false })
    expect(legacyOptions({ start: " ", end: " ", businessDays: "on" }, "date-difference")).toEqual({
      start: "2026-01-01",
      end: "2026-02-01",
      businessDays: true,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "date-difference",
      name: "Date Difference",
      category: "utilities",
      alsoIn: ["business"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.start).toMatchObject({ type: "text", default: "2026-01-01" })
    expect(meta.fields.end).toMatchObject({ type: "text", default: "2026-02-01" })
    expect(meta.fields.businessDays).toMatchObject({ type: "toggle", default: true })
  })
})
