import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "unit-price",
  locale: "en-US",
} as const

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("unit-price", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Item B is better value: 10.0% cheaper per g.")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Better value",
      value: "Item B",
      caption: "10.0% cheaper per g",
      tone: "good",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Item A", "$4.00", "500 g", "$0.0080 per g · $0.80 per 100 g · $8.00 per kg"],
      ["Item B", "$5.40", "750 g", "$0.0072 per g · $0.72 per 100 g · $7.20 per kg"],
    ])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Cheaper item", value: "Item B" },
      { label: "Saving", value: "10.0% per g" },
      { label: "Difference", value: "$0.0008 per g" },
    ])
  })

  it("normalises kilograms and grams before comparing", () => {
    const result = computeWith(definition, {
      priceA: 3,
      sizeA: 1,
      unitA: "kg",
      priceB: 2,
      sizeB: 500,
      unitB: "g",
    })

    expect(result.primaryText).toBe("Item A is better value: 25.0% cheaper per g.")
    expect(metricOf(result.blocks).value).toBe("Item A")
    expect(tableOf(result.blocks).rows[0]).toEqual([
      "Item A",
      "$3.00",
      "1 kg",
      "$0.0030 per g · $0.30 per 100 g · $3.00 per kg",
    ])
    expect(statsOf(result.blocks).items[1]).toEqual({ label: "Saving", value: "25.0% per g" })
  })

  it("compares pieces and reports an equal price", () => {
    const pieces = computeWith(definition, {
      priceA: 3,
      sizeA: 6,
      unitA: "piece",
      priceB: 5,
      sizeB: 12,
      unitB: "piece",
    })
    expect(pieces.primaryText).toBe("Item B is better value: 16.7% cheaper per piece.")
    expect(tableOf(pieces.blocks).rows).toEqual([
      ["Item A", "$3.00", "6 piece", "$0.50 per piece"],
      ["Item B", "$5.00", "12 piece", "$0.42 per piece"],
    ])

    const equal = computeWith(definition, {
      priceA: 4,
      sizeA: 500,
      unitA: "g",
      priceB: 8,
      sizeB: 1,
      unitB: "kg",
    })
    expect(equal.primaryText).toBe("Both items cost the same per g.")
    expect(metricOf(equal.blocks)).toMatchObject({
      value: "Neither",
      caption: "Same price per g",
      tone: "neutral",
    })
    expect(statsOf(equal.blocks).items[1]).toEqual({ label: "Saving", value: "None" })
  })

  it("returns a notice for a bad price or incompatible units", () => {
    expect(
      definition.compute(
        {
          priceA: 0,
          sizeA: 500,
          unitA: "g",
          priceB: 5.4,
          sizeB: 750,
          unitB: "g",
        },
        context,
      ).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check item A's price.",
      body: "Item A price must be above zero.",
    })

    expect(
      definition.compute(
        {
          priceA: 4,
          sizeA: 500,
          unitA: "g",
          priceB: 5.4,
          sizeB: 750,
          unitB: "kg",
        },
        context,
      ).blocks[0],
    ).toMatchObject({ kind: "metric" })

    expect(
      computeWith(definition, {
        priceA: 4,
        sizeA: 500,
        unitA: "g",
        priceB: 5.4,
        sizeB: 750,
        unitB: "ml",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the units.",
      body: "Choose compatible units: grams with kilograms, or millilitres with litres.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("unit-price has no legacyOptions")

    expect(legacyOptions({}, "unit-price")).toEqual({
      priceA: 4,
      sizeA: 500,
      unitA: "g",
      priceB: 5.4,
      sizeB: 750,
      unitB: "g",
    })
    expect(
      legacyOptions(
        {
          priceA: "3",
          sizeA: "1000",
          unitA: "kg",
          priceB: "2.5",
          sizeB: "2",
          unitB: "l",
        },
        "unit-price",
      ),
    ).toEqual({
      priceA: 3,
      sizeA: 1000,
      unitA: "kg",
      priceB: 2.5,
      sizeB: 2,
      unitB: "l",
    })
    expect(
      legacyOptions(
        {
          priceA: "cheap",
          sizeA: "big",
          unitA: "oz",
          priceB: "pricey",
          sizeB: "small",
          unitB: "each",
        },
        "unit-price",
      ),
    ).toEqual({
      priceA: 4,
      sizeA: 500,
      unitA: "g",
      priceB: 5.4,
      sizeB: 750,
      unitB: "g",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "unit-price",
      name: "Unit Price Comparison",
      category: "business",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.priceA).toMatchObject({ type: "number", default: 4, min: 0.01 })
    expect(meta.fields.sizeA).toMatchObject({ type: "number", default: 500, min: 0.01 })
    expect(meta.fields.unitA).toMatchObject({ type: "choice", default: "g" })
    expect(meta.fields.priceB).toMatchObject({ type: "number", default: 5.4, min: 0.01 })
    expect(meta.fields.sizeB).toMatchObject({ type: "number", default: 750, min: 0.01 })
    expect(meta.fields.unitB).toMatchObject({ type: "choice", default: "g" })
  })
})
