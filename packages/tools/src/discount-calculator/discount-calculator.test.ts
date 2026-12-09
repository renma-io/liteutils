import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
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

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("discount-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$90.00")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Final price",
      value: "$90.00",
      caption: "$120.00 list · 25% off · 0% tax",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Sale price", value: "$90.00" },
      { label: "You save", value: "$30.00" },
      { label: "Tax", value: "$0.00" },
      { label: "Effective discount", value: "25%" },
    ])
  })

  it("adds tax after the discount", () => {
    const result = computeWith(definition, { price: 120, discount: 25, tax: 10 })
    expect(result.primaryText).toBe("$99.00")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Sale price", value: "$90.00" },
      { label: "You save", value: "$30.00" },
      { label: "Tax", value: "$9.00" },
      { label: "Effective discount", value: "25%" },
    ])
    expect(tableOf(result.blocks).rows).toContainEqual(["25%", "$90.00", "$99.00"])
  })

  it("handles zero, full and different-currency discounts", () => {
    expect(computeWith(definition, { price: 0, discount: 40 }).primaryText).toBe("$0.00")
    expect(computeWith(definition, { price: 200, discount: 100 }).primaryText).toBe("$0.00")
    expect(computeWith(definition, { price: 200, discount: 50, tax: 0 }).primaryText).toBe(
      "$100.00",
    )
    expect(
      computeWith(definition, { price: 100, discount: 0, tax: 20, currency: "EUR" }).primaryText,
    ).toBe("€120.00")
  })

  it("returns a notice for negative or out-of-range values", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "discount-calculator",
      locale: "en-US",
    }
    const base = { price: 120, discount: 25, tax: 0, currency: "USD" as const }
    for (const input of [
      { ...base, price: -1 },
      { ...base, discount: -1 },
      { ...base, discount: 101 },
      { ...base, tax: -1 },
      { ...base, tax: 101 },
      { ...base, price: Number.NaN },
      { ...base, discount: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the price and rates.",
      })
    }
  })

  it("ships the discount preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "discount-calculator",
      name: "Discount Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.price).toMatchObject({ type: "number", default: 120, min: 0 })
    expect(meta.fields.discount).toMatchObject({ type: "number", default: 25, max: 100 })
  })
})
