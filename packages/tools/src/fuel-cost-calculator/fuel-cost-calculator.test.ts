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

describe("fuel-cost-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$23.33")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Fuel cost",
      value: "$23.33",
      caption: "6.667 gal over 200 mi",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Fuel used", value: "6.667 gal" },
      { label: "Distance", value: "200 mi" },
      { label: "Cost per unit", value: "$0.12/mi" },
      { label: "Fuel economy", value: "30 mpg" },
      { label: "Equivalent", value: "7.84 L/100 km" },
      { label: "Price", value: "$3.50/gal" },
    ])
  })

  it("doubles the trip for a round trip", () => {
    const result = computeWith(definition, { roundTrip: true })
    expect(result.primaryText).toBe("$46.67")
    expect(metricOf(result.blocks).caption).toBe("13.333 gal over 400 mi")
    expect(statsOf(result.blocks).items[1]).toEqual({ label: "Distance", value: "400 mi" })
  })

  it("calculates a metric trip and its mpg equivalent", () => {
    const result = computeWith(definition, { units: "metric" })
    expect(result.primaryText).toBe("$36.00")
    expect(metricOf(result.blocks).caption).toBe("24 L over 300 km")
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Fuel economy",
      value: "8 L/100 km",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Equivalent",
      value: "29.4 mpg",
    })

    const euros = computeWith(definition, { units: "metric", currency: "EUR" })
    expect(euros.primaryText).toBe("€36.00")
  })

  it("handles zero distance and the distance table", () => {
    const zero = computeWith(definition, { distanceMi: 0 })
    expect(zero.primaryText).toBe("$0.00")
    expect(statsOf(zero.blocks).items[0]).toEqual({ label: "Fuel used", value: "0 gal" })
    expect(tableOf(zero.blocks).rows[0]).toEqual(["25", "0.833", "$2.92"])
  })

  it("returns a notice for zero efficiency, negative values or non-finite input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "fuel-cost-calculator",
      locale: "en-US",
    }
    const base = {
      units: "imperial" as const,
      distanceMi: 200,
      mpg: 30,
      pricePerGal: 3.5,
      distanceKm: 300,
      consumption: 8,
      pricePerL: 1.5,
      roundTrip: false,
      currency: "USD" as const,
    }
    for (const input of [
      { ...base, mpg: 0 },
      { ...base, distanceMi: -1 },
      { ...base, pricePerGal: -1 },
      { ...base, mpg: Number.NaN },
      { ...base, pricePerGal: Number.POSITIVE_INFINITY },
      { ...base, units: "metric" as const, consumption: 0 },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the trip figures.",
      })
    }
  })

  it("ships the fuel preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "fuel-cost-calculator",
      name: "Fuel Cost Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.distanceMi).toMatchObject({ type: "number", default: 200 })
    expect(meta.fields.units).toMatchObject({ type: "choice", default: "imperial" })
  })
})
