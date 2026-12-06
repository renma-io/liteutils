import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "ingredient-converter",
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

describe("ingredient-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("1 cups flour ≈ 127.2 g")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Weight",
      value: "127.2 g",
      caption: "1 cups flour at 0.53 g/ml",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Cups", "1"],
      ["Tablespoons", "16"],
      ["Millilitres", "240"],
    ])
  })

  it("converts sugar in tablespoons and water in millilitres", () => {
    const sugar = computeWith(definition, { ingredient: "sugar", amount: 2, unit: "tbsp" })
    expect(sugar.primaryText).toBe("2 tbsp sugar ≈ 25.5 g")
    expect(metricOf(sugar.blocks).value).toBe("25.5 g")
    expect(tableOf(sugar.blocks).rows).toEqual([
      ["Cups", "0.13"],
      ["Tablespoons", "2"],
      ["Millilitres", "30"],
    ])

    const water = computeWith(definition, { ingredient: "water", amount: 250, unit: "ml" })
    expect(water.primaryText).toBe("250 ml water ≈ 250 g")
    expect(metricOf(water.blocks).value).toBe("250 g")
  })

  it("handles zero and negative amounts without a negative weight", () => {
    const zero = computeWith(definition, { amount: 0 })
    expect(zero.primaryText).toBe("0 cups flour ≈ 0 g")
    expect(metricOf(zero.blocks).value).toBe("0 g")

    const negative = definition.compute(
      { ingredient: "flour", amount: -2, unit: "cups" },
      context,
    )
    expect(negative.primaryText).toBe("0 cups flour ≈ 0 g")
    expect(metricOf(negative.blocks).value).toBe("0 g")
  })

  it("falls back to flour density and a millilitre amount for unknown cast values", () => {
    const result = definition.compute(
      { ingredient: "duck" as "flour", amount: 2, unit: "litres" as "ml" },
      context,
    )
    expect(result.primaryText).toBe("2 litres duck ≈ 1.1 g")
    expect(metricOf(result.blocks).value).toBe("1.1 g")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("ingredient-converter has no legacyOptions")

    expect(legacyOptions({}, "ingredient-converter")).toEqual({
      ingredient: "flour",
      amount: 1,
      unit: "cups",
    })
    expect(
      legacyOptions(
        { ingredient: "cocoa", amount: "0.5", unit: "tbsp" },
        "ingredient-converter",
      ),
    ).toEqual({ ingredient: "cocoa", amount: 0.5, unit: "tbsp" })
    expect(
      legacyOptions(
        { ingredient: "duck", amount: "lots", unit: "litres" },
        "ingredient-converter",
      ),
    ).toEqual({ ingredient: "flour", amount: 1, unit: "cups" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "ingredient-converter",
      name: "Ingredient Converter",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.ingredient).toMatchObject({ type: "choice", default: "flour" })
    expect(meta.fields.amount).toMatchObject({ type: "number", default: 1, min: 0 })
    expect(meta.fields.unit).toMatchObject({ type: "choice", default: "cups" })
  })
})
