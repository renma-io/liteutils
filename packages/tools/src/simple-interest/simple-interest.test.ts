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

describe("simple-interest", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$1,500.00")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Simple interest",
      value: "$1,500.00",
      caption: "$10,000.00 at 5% for 3 years",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Total balance", value: "$11,500.00" },
      { label: "Principal", value: "$10,000.00" },
      { label: "Interest per year", value: "$500.00" },
      { label: "Rate", value: "5%" },
      { label: "Time", value: "3 years" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["0", "$0.00", "$10,000.00"],
      ["1", "$500.00", "$10,500.00"],
      ["2", "$1,000.00", "$11,000.00"],
      ["3", "$1,500.00", "$11,500.00"],
    ])
  })

  it("computes known values with a fractional time", () => {
    const result = computeWith(definition, { principal: 5000, rate: 4.5, years: 2.5 })
    expect(result.primaryText).toBe("$562.50")
    expect(statsOf(result.blocks).items[0]).toEqual({
      label: "Total balance",
      value: "$5,562.50",
    })
    expect(tableOf(result.blocks).rows.at(-1)).toEqual(["2.5", "$562.50", "$5,562.50"])
    expect(tableOf(result.blocks).rows).toHaveLength(3)
  })

  it("handles zero principal, zero rate and zero time", () => {
    expect(computeWith(definition, { principal: 0 }).primaryText).toBe("$0.00")
    expect(computeWith(definition, { rate: 0 }).primaryText).toBe("$0.00")
    const zeroTime = computeWith(definition, { years: 0 })
    expect(zeroTime.primaryText).toBe("$0.00")
    expect(tableOf(zeroTime.blocks).rows).toEqual([["0", "$0.00", "$10,000.00"]])
  })

  it("uses the chosen currency", () => {
    const euros = computeWith(definition, { currency: "EUR" })
    expect(euros.primaryText).toBe("€1,500.00")
    expect(metricOf(euros.blocks).value).toBe("€1,500.00")
  })

  it("returns a notice for negative, over-limit or non-finite values", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "simple-interest",
      locale: "en-US",
    }
    const base = { principal: 10_000, rate: 5, years: 3, currency: "USD" as const }
    for (const input of [
      { ...base, principal: -1 },
      { ...base, rate: -1 },
      { ...base, years: -1 },
      { ...base, rate: 1001 },
      { ...base, years: 201 },
      { ...base, principal: Number.NaN },
      { ...base, rate: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the interest figures.",
      })
    }
  })

  it("ships the simple-interest preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "simple-interest",
      name: "Simple Interest",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.principal).toMatchObject({ type: "number", default: 10_000 })
    expect(meta.fields.rate).toMatchObject({ type: "number", default: 5 })
    expect(meta.fields.years).toMatchObject({ type: "number", default: 3 })
  })
})
