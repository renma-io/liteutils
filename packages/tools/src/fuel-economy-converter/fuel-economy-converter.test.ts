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

describe("fuel-economy-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("30 US mpg = 7.84 L/100 km")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "L/100 km",
      value: "7.84",
      caption: "30 US mpg · 12.75 km/L",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "US mpg", value: "30" },
      { label: "UK mpg", value: "36.03" },
      { label: "km/L", value: "12.75" },
    ])
  })

  it("converts UK mpg without treating it as a US gallon", () => {
    const result = computeWith(definition, { value: 40, fromUnit: "uk-mpg" })

    expect(result.primaryText).toBe("40 UK mpg = 7.06 L/100 km")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "US mpg", value: "33.31" },
      { label: "UK mpg", value: "40" },
      { label: "km/L", value: "14.16" },
    ])
  })

  it("converts L/100 km and km/L in both directions", () => {
    const litres = computeWith(definition, { value: 8, fromUnit: "l-100km" })
    expect(litres.primaryText).toBe("8 L/100 km = 8 L/100 km")
    expect(statsOf(litres.blocks).items).toEqual([
      { label: "US mpg", value: "29.4" },
      { label: "UK mpg", value: "35.31" },
      { label: "km/L", value: "12.5" },
    ])

    const kilometres = computeWith(definition, { value: 20, fromUnit: "km-l" })
    expect(kilometres.primaryText).toBe("20 km/L = 5 L/100 km")
    expect(statsOf(kilometres.blocks).items).toEqual([
      { label: "US mpg", value: "47.04" },
      { label: "UK mpg", value: "56.5" },
      { label: "km/L", value: "20" },
    ])
  })

  it("estimates trip fuel and cost in kilometres, miles and gallons", () => {
    const metric = computeWith(definition, { distance: 100, fuelPrice: 1.5 })
    expect(statsOf(metric.blocks).items.slice(3)).toEqual([
      { label: "Trip fuel", value: "7.84 L for 100 km" },
      { label: "Trip cost", value: "11.76 in your price unit" },
    ])

    const imperial = computeWith(definition, {
      distance: 100,
      distanceUnit: "mi",
      fuelPrice: 4,
      priceUnit: "us-gallon",
    })
    expect(statsOf(imperial.blocks).items.slice(3)).toEqual([
      { label: "Trip fuel", value: "12.62 L for 160.93 km" },
      { label: "Trip cost", value: "13.33 in your price unit" },
    ])

    const noDistance = computeWith(definition, { fuelPrice: 1.5 })
    expect(noDistance.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Add a trip distance.",
    })
  })

  it("keeps zero trip values quiet and rejects a zero consumption", () => {
    const zero = computeWith(definition, { distance: 0, fuelPrice: 0 })
    expect(statsOf(zero.blocks).items).toEqual([
      { label: "US mpg", value: "30" },
      { label: "UK mpg", value: "36.03" },
      { label: "km/L", value: "12.75" },
    ])

    const zeroConsumption = definition.compute(
      {
        value: 0,
        fromUnit: "us-mpg",
        distance: 0,
        distanceUnit: "km",
        fuelPrice: 0,
        priceUnit: "liter",
      },
      {
        now: new Date(2026, 11, 4),
        random: () => 0.5,
        presetSlug: "fuel-economy-converter",
        locale: "en-US",
      },
    )
    expect(zeroConsumption.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the consumption.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) {
      throw new Error("fuel-economy-converter has no legacyOptions")
    }

    expect(legacyOptions({}, "fuel-economy-converter")).toEqual({
      value: 30,
      fromUnit: "us-mpg",
      distance: 0,
      distanceUnit: "km",
      fuelPrice: 0,
      priceUnit: "liter",
    })
    expect(
      legacyOptions(
        {
          value: "40",
          fromUnit: "uk-mpg",
          distance: "120",
          distanceUnit: "mi",
          fuelPrice: "4",
          priceUnit: "us-gallon",
        },
        "fuel-economy-converter",
      ),
    ).toEqual({
      value: 40,
      fromUnit: "uk-mpg",
      distance: 120,
      distanceUnit: "mi",
      fuelPrice: 4,
      priceUnit: "us-gallon",
    })
    expect(
      legacyOptions(
        {
          value: "fast",
          fromUnit: "bogus",
          distance: "-10",
          distanceUnit: "bogus",
          fuelPrice: "-2",
          priceUnit: "bogus",
        },
        "fuel-economy-converter",
      ),
    ).toEqual({
      value: 30,
      fromUnit: "us-mpg",
      distance: 0,
      distanceUnit: "km",
      fuelPrice: 0,
      priceUnit: "liter",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "fuel-economy-converter",
      name: "Fuel Economy Converter",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "number", default: 30 })
    expect(meta.fields.fromUnit).toMatchObject({ type: "choice", default: "us-mpg" })
    expect(meta.fields.distance).toMatchObject({ type: "number", default: 0 })
  })
})
