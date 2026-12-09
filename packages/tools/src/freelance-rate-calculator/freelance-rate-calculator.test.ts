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

describe("freelance-rate-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$127.54")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Hourly rate",
      value: "$127.54",
      caption: "1,150 billable hours a year · 25% tax reserve",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Revenue target", value: "$146,666.67" },
      { label: "Billable hours", value: "1,150" },
      { label: "Day rate (8 h)", value: "$1,020.29" },
      { label: "Week rate", value: "$3,188.41" },
      { label: "Monthly revenue", value: "$12,222.22" },
      { label: "Tax reserve", value: "$36,666.67" },
    ])
  })

  it("computes known rates with and without tax", () => {
    const noTax = computeWith(definition, { taxRate: 0 })
    expect(metricOf(noTax.blocks).value).toBe("$95.65")
    expect(statsOf(noTax.blocks).items[0]).toEqual({
      label: "Revenue target",
      value: "$110,000.00",
    })

    const packed = computeWith(definition, {
      income: 80_000,
      expenses: 20_000,
      taxRate: 20,
      hoursPerWeek: 40,
      weeksPerYear: 50,
    })
    expect(metricOf(packed.blocks).value).toBe("$62.50")
    expect(statsOf(packed.blocks).items[1]).toEqual({ label: "Billable hours", value: "2,000" })
  })

  it("handles zero income and scales the scenario table", () => {
    const zero = computeWith(definition, { income: 0, expenses: 0 })
    expect(zero.primaryText).toBe("$0.00")
    const scenarios = tableOf(computeWith(definition, {}).blocks)
    expect(scenarios.rows).toHaveLength(6)
    expect(scenarios.rows[2]).toEqual(["25", "$127.54", "$1,020.29"])
  })

  it("uses the chosen currency", () => {
    expect(computeWith(definition, { currency: "GBP" }).primaryText).toBe("£127.54")
    expect(computeWith(definition, { currency: "EUR" }).primaryText).toBe("€127.54")
  })

  it("returns a notice for impossible hours, a 100% tax or bad numbers", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "freelance-rate-calculator",
      locale: "en-US",
    }
    const base = {
      income: 100_000,
      expenses: 10_000,
      taxRate: 25,
      hoursPerWeek: 25,
      weeksPerYear: 46,
      currency: "USD" as const,
    }
    for (const input of [
      { ...base, income: -1 },
      { ...base, expenses: -1 },
      { ...base, taxRate: 100 },
      { ...base, hoursPerWeek: 0 },
      { ...base, weeksPerYear: 0 },
      { ...base, income: Number.NaN },
      { ...base, taxRate: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the income and hours.",
      })
    }
  })

  it("ships the freelance preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "freelance-rate-calculator",
      name: "Freelance Rate Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.income).toMatchObject({ type: "number", default: 100_000 })
    expect(meta.fields.taxRate).toMatchObject({ type: "number", default: 25, max: 99 })
  })
})
