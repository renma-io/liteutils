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

describe("inflation-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$134.39")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Future cost",
      value: "$134.39",
      caption: "$100.00 after 10 years at 3% a year",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Purchasing power", value: "$74.41" },
      { label: "Total inflation", value: "34.3916%" },
      { label: "Value multiple", value: "1.3439×" },
      { label: "Average rate", value: "3%" },
    ])
    expect(tableOf(result.blocks).rows).toHaveLength(11)
  })

  it("handles zero years, zero amount and deflation", () => {
    const zeroYears = computeWith(definition, { years: 0 })
    expect(zeroYears.primaryText).toBe("$100.00")
    expect(statsOf(zeroYears.blocks).items).toContainEqual({
      label: "Purchasing power",
      value: "$100.00",
    })
    expect(statsOf(zeroYears.blocks).items).toContainEqual({
      label: "Total inflation",
      value: "0%",
    })

    const zeroAmount = computeWith(definition, { amount: 0 })
    expect(zeroAmount.primaryText).toBe("$0.00")

    const deflation = computeWith(definition, { rate: -2, years: 5 })
    expect(deflation.primaryText).toBe("$90.39")
    expect(statsOf(deflation.blocks).items[0]).toEqual({
      label: "Purchasing power",
      value: "$110.63",
    })
  })

  it("compares two CPI values", () => {
    const result = computeWith(definition, { mode: "cpi", startCpi: 260, endCpi: 310 })
    expect(result.primaryText).toBe("$119.23")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Adjusted value",
      value: "$119.23",
      caption: "$100.00 at CPI 260 → 310",
    })
    expect(statsOf(result.blocks).items[0]).toEqual({
      label: "Total inflation",
      value: "19.2308%",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Start", "260", "$100.00"],
      ["End", "310", "$119.23"],
    ])
  })

  it("returns a notice for a −100% rate, negative years, bad CPI or non-finite input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "inflation-calculator",
      locale: "en-US",
    }
    const base = {
      mode: "rate" as const,
      amount: 100,
      rate: 3,
      years: 10,
      startCpi: 260,
      endCpi: 310,
      currency: "USD" as const,
    }
    for (const input of [
      { ...base, rate: -100 },
      { ...base, years: -1 },
      { ...base, amount: -1 },
      { ...base, rate: Number.NaN },
      { ...base, years: Number.POSITIVE_INFINITY },
      { ...base, rate: 1000, years: 1000 },
      { ...base, mode: "cpi" as const, startCpi: 0 },
      { ...base, mode: "cpi" as const, endCpi: -1 },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the inflation figures.",
      })
    }
  })

  it("ships the inflation preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "inflation-calculator",
      name: "Inflation Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.rate).toMatchObject({ type: "number", default: 3 })
    expect(meta.fields.years).toMatchObject({ type: "number", default: 10 })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "rate" })
  })
})
