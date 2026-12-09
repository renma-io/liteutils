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
    expect(results).toHaveLength(2)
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

  it("adds and subtracts whole days, weeks, months and years", () => {
    const plusDays = computeWith(definition, {
      mode: "add",
      start: "2026-01-01",
      amount: 30,
      unit: "days",
      direction: "add",
    })
    expect(plusDays.primaryText).toBe("2026-01-31")
    expect(metricOf(plusDays.blocks)).toMatchObject({
      label: "Resulting date",
      value: "2026-01-31",
      caption: "2026-01-01 + 30 days",
    })
    expect(statsOf(plusDays.blocks).items).toEqual([
      { label: "Weekday", value: "Saturday" },
      { label: "Days from start", value: "+30" },
      { label: "Start weekday", value: "Thursday" },
    ])

    expect(
      computeWith(definition, {
        mode: "add",
        start: "2026-01-15",
        amount: 4,
        unit: "weeks",
        direction: "subtract",
      }).primaryText,
    ).toBe("2025-12-18")
    expect(
      computeWith(definition, { mode: "add", start: "2024-01-31", amount: 1, unit: "months" })
        .primaryText,
    ).toBe("2024-02-29")
    expect(
      computeWith(definition, { mode: "add", start: "2024-02-29", amount: 1, unit: "years" })
        .primaryText,
    ).toBe("2025-02-28")
  })

  it("keeps a zero offset on the same date and explains month clamping", () => {
    const same = computeWith(definition, {
      mode: "add",
      start: "2026-12-31",
      amount: 0,
      unit: "days",
    })
    expect(same.primaryText).toBe("2026-12-31")
    expect(statsOf(same.blocks).items[1]).toEqual({ label: "Days from start", value: "0" })

    const clamped = computeWith(definition, {
      mode: "add",
      start: "2026-01-31",
      amount: 1,
      unit: "months",
    })
    expect(clamped.primaryText).toBe("2026-02-28")
    expect(clamped.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Month ends are clamped.",
    })
  })

  it("returns a notice for a bad start, a fractional amount or an impossible year", () => {
    expect(
      computeWith(definition, { mode: "add", start: "2026-02-30", amount: 1 }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The start date is not a real calendar date.",
    })
    expect(
      definition.compute(
        {
          mode: "add",
          start: "2026-01-01",
          end: "2026-02-01",
          businessDays: true,
          amount: -1,
          unit: "days",
          direction: "add",
        },
        {
          now: new Date(),
          random: () => 0.5,
          presetSlug: "add-days",
          locale: "en-US",
        },
      ).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The amount must be a whole number of zero or more.",
    })
    expect(
      computeWith(definition, { mode: "add", start: "9999-12-31", amount: 1 }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The resulting year must stay between 0001 and 9999.",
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

    expect(meta.presets[1]).toMatchObject({
      slug: "add-days",
      name: "Add / Subtract Days",
      category: "utilities",
      locked: { mode: "add" },
    })
    expect(meta.presets[1]?.copy.howTo).toHaveLength(3)
    expect(meta.presets[1]?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })
})
