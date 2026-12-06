import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "profit-margin",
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

describe("profit-margin", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("40.00% margin · $40.00 profit · 66.67% markup")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Margin",
      value: "40.00%",
      caption: "$40.00 profit on $100.00",
      tone: "good",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Profit", value: "$40.00", tone: "good" },
      { label: "Markup", value: "66.67%" },
      { label: "Cost", value: "$60.00" },
      { label: "Selling price", value: "$100.00" },
    ])
  })

  it("keeps margin and markup distinct for a second price", () => {
    const result = computeWith(definition, { cost: 60, price: 90 })

    expect(result.primaryText).toBe("33.33% margin · $30.00 profit · 50.00% markup")
    expect(metricOf(result.blocks).value).toBe("33.33%")
    expect(statsOf(result.blocks).items[1]).toEqual({ label: "Markup", value: "50.00%" })
  })

  it("reports a loss and the zero-cost markup case", () => {
    const loss = computeWith(definition, { cost: 100, price: 80 })
    expect(loss.primaryText).toBe("-25.00% margin · -$20.00 profit · -20.00% markup")
    expect(metricOf(loss.blocks)).toMatchObject({ value: "-25.00%", tone: "bad" })
    expect(statsOf(loss.blocks).items[0]).toMatchObject({ value: "-$20.00", tone: "bad" })

    const free = computeWith(definition, { cost: 0, price: 100 })
    expect(free.primaryText).toBe("100.00% margin · $100.00 profit · n/a (no cost) markup")
    expect(statsOf(free.blocks).items[1]).toEqual({ label: "Markup", value: "n/a (no cost)" })
  })

  it("returns a notice for a negative cost or a zero price", () => {
    expect(
      definition.compute({ cost: -1, price: 100 }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the cost.",
      body: "Cost cannot be negative.",
    })
    expect(
      definition.compute({ cost: 60, price: 0 }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the selling price.",
      body: "Selling price must be above zero.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("profit-margin has no legacyOptions")

    expect(legacyOptions({}, "profit-margin")).toEqual({ cost: 60, price: 100 })
    expect(legacyOptions({ cost: "45", price: "90" }, "profit-margin")).toEqual({
      cost: 45,
      price: 90,
    })
    expect(legacyOptions({ cost: "cheap", price: "free" }, "profit-margin")).toEqual({
      cost: 60,
      price: 100,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "profit-margin",
      name: "Profit Margin Calculator",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.cost).toMatchObject({ type: "number", default: 60, min: 0 })
    expect(meta.fields.price).toMatchObject({ type: "number", default: 100, min: 0.01 })
  })
})
