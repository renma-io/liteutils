import { describe, expect, it } from "vitest"
import type { MetricBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "tip-split",
  locale: "en-US",
} as const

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

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block as NoticeBlock
}

describe("tip-split", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$35.40 per person · $141.60 total")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Per person",
      value: "$35.40",
      caption: "4 people · $141.60 total",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Bill", value: "$120.00" },
      { label: "Tax", value: "$0.00 (0%)" },
      { label: "Tip", value: "$21.60 (18%)" },
      { label: "Total", value: "$141.60" },
      { label: "Tip per person", value: "$5.40" },
    ])
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
  })

  it("adds tax to the total but keeps the tip on the bill", () => {
    const result = computeWith(definition, {
      bill: 100,
      tipPercent: 20,
      people: 4,
      taxPercent: 10,
    })

    expect(result.primaryText).toBe("$32.50 per person · $130.00 total")
    expect(metricOf(result.blocks).value).toBe("$32.50")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Bill", value: "$100.00" },
      { label: "Tax", value: "$10.00 (10%)" },
      { label: "Tip", value: "$20.00 (20%)" },
      { label: "Total", value: "$130.00" },
      { label: "Tip per person", value: "$5.00" },
    ])
    expect(noticeOf(result.blocks)).toMatchObject({
      tone: "info",
      title: "Tip is calculated on the bill before tax.",
    })
  })

  it("rounds the people count like the legacy stepper", () => {
    const result = computeWith(definition, {
      bill: 120,
      tipPercent: 18,
      people: 3.6,
      taxPercent: 0,
    })
    expect(result.primaryText).toBe("$35.40 per person · $141.60 total")
    expect(metricOf(result.blocks).caption).toContain("4 people")
  })

  it("returns a notice for bad input instead of throwing", () => {
    expect(
      computeWith(definition, { bill: 0, tipPercent: 18, people: 4, taxPercent: 0 }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the bill.",
      body: "Enter a bill amount above zero.",
    })
    expect(
      definition.compute({ bill: 120, tipPercent: 101, people: 4, taxPercent: 0 }, context)
        .blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the percentages.",
      body: "Keep the tip and tax percentages at 100% or less.",
    })
    expect(
      definition.compute({ bill: 120, tipPercent: 18, people: 0.4, taxPercent: 0 }, context)
        .blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the people.",
      body: "Enter at least one person.",
    })
    expect(
      definition.compute({ bill: 120, tipPercent: 18, people: 4, taxPercent: -1 }, context)
        .blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the tax.",
      body: "The tax percentage cannot be negative.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("tip-split has no legacyOptions")

    expect(legacyOptions({}, "tip-split")).toEqual({
      bill: 120,
      tipPercent: 18,
      people: 4,
      taxPercent: 0,
    })
    expect(
      legacyOptions(
        { bill: "85", tipPercent: "15", people: "3", taxPercent: "8.5" },
        "tip-split",
      ),
    ).toEqual({ bill: 85, tipPercent: 15, people: 3, taxPercent: 8.5 })
    expect(
      legacyOptions(
        { bill: "lots", tipPercent: "generous", people: "many", taxPercent: "some" },
        "tip-split",
      ),
    ).toEqual({ bill: 120, tipPercent: 18, people: 4, taxPercent: 0 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "tip-split",
      name: "Bill Split",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.bill).toMatchObject({ type: "number", default: 120, min: 0 })
    expect(meta.fields.tipPercent).toMatchObject({ type: "number", default: 18, min: 0, max: 100 })
    expect(meta.fields.people).toMatchObject({ type: "number", default: 4, min: 1, max: 100 })
    expect(meta.fields.taxPercent).toMatchObject({ type: "number", default: 0, min: 0, max: 100 })
  })
})
