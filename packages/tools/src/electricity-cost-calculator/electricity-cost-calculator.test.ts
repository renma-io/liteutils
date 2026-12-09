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

describe("electricity-cost-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$4.50")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Cost",
      value: "$4.50",
      caption: "30 kWh over 30 days at $0.15/kWh",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Energy", value: "30 kWh" },
      { label: "Per day", value: "$0.15" },
      { label: "Per 30 days", value: "$4.50" },
      { label: "Per year", value: "$54.75" },
      { label: "Load", value: "1,000 W · 1 h/day" },
    ])
  })

  it("scales with power, hours, devices and the rate", () => {
    const heater = computeWith(definition, {
      watts: 2000,
      hoursPerDay: 5,
      days: 30,
      rate: 0.2,
    })
    expect(heater.primaryText).toBe("$60.00")
    expect(statsOf(heater.blocks).items[0]).toEqual({ label: "Energy", value: "300 kWh" })

    const doubled = computeWith(definition, { quantity: 2 })
    expect(doubled.primaryText).toBe("$9.00")
    expect(statsOf(doubled.blocks).items[4]).toEqual({ label: "Load", value: "2,000 W · 1 h/day" })
  })

  it("handles zero power and a zero-day period", () => {
    expect(computeWith(definition, { watts: 0 }).primaryText).toBe("$0.00")
    const zeroDays = computeWith(definition, { days: 0 })
    expect(zeroDays.primaryText).toBe("$0.00")
    expect(statsOf(zeroDays.blocks).items[1]).toEqual({ label: "Per day", value: "$0.15" })
  })

  it("renders the period table and the chosen currency", () => {
    const result = computeWith(definition, { currency: "EUR" })
    expect(result.primaryText).toBe("€4.50")
    expect(tableOf(result.blocks).rows).toEqual([
      ["One day", "1 kWh", "€0.15"],
      ["One week", "7 kWh", "€1.05"],
      ["30 days", "30 kWh", "€4.50"],
      ["90 days", "90 kWh", "€13.50"],
      ["One year", "365 kWh", "€54.75"],
    ])
  })

  it("returns a notice for negative, over-limit or non-finite values", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "electricity-cost-calculator",
      locale: "en-US",
    }
    const base = {
      watts: 1000,
      quantity: 1,
      hoursPerDay: 1,
      days: 30,
      rate: 0.15,
      currency: "USD" as const,
    }
    for (const input of [
      { ...base, watts: -1 },
      { ...base, quantity: 0 },
      { ...base, quantity: -2 },
      { ...base, hoursPerDay: 25 },
      { ...base, days: -1 },
      { ...base, rate: -0.1 },
      { ...base, watts: Number.NaN },
      { ...base, rate: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the power figures.",
      })
    }
  })

  it("ships the electricity preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "electricity-cost-calculator",
      name: "Electricity Cost Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.watts).toMatchObject({ type: "number", default: 1000 })
    expect(meta.fields.rate).toMatchObject({ type: "number", default: 0.15 })
  })
})
