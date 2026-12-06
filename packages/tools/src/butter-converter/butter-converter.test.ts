import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "butter-converter",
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

describe("butter-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("113 g butter")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Butter",
      value: "113 g",
      caption: "1 US sticks · 0.5 cups · 8 tbsp",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "US sticks", value: "1" },
      { label: "Cups", value: "0.5" },
      { label: "Grams", value: "113 g" },
      { label: "Tablespoons", value: "8" },
    ])
  })

  it("converts cups to grams and sticks", () => {
    const result = computeWith(definition, { amount: 2, unit: "cups" })

    expect(result.primaryText).toBe("454 g butter")
    expect(metricOf(result.blocks).value).toBe("454 g")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "US sticks", value: "4.02" },
      { label: "Cups", value: "2" },
      { label: "Grams", value: "454 g" },
      { label: "Tablespoons", value: "32" },
    ])
  })

  it("converts tablespoons and grams, including a zero amount", () => {
    const tablespoons = computeWith(definition, { amount: 4, unit: "tbsp" })
    expect(tablespoons.primaryText).toBe("56.8 g butter")
    expect(metricOf(tablespoons.blocks).value).toBe("56.8 g")

    const grams = computeWith(definition, { amount: 250, unit: "grams" })
    expect(grams.primaryText).toBe("250 g butter")
    expect(metricOf(grams.blocks).value).toBe("250 g")

    const zero = computeWith(definition, { amount: 0, unit: "sticks" })
    expect(zero.primaryText).toBe("0 g butter")
    expect(metricOf(zero.blocks).caption).toBe("0 US sticks · 0 cups · 0 tbsp")
  })

  it("clamps a negative amount instead of failing", () => {
    const result = definition.compute({ amount: -1, unit: "cups" }, context)
    expect(result.primaryText).toBe("0 g butter")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("butter-converter has no legacyOptions")

    expect(legacyOptions({}, "butter-converter")).toEqual({ amount: 1, unit: "sticks" })
    expect(legacyOptions({ amount: "2.5", unit: "tbsp" }, "butter-converter")).toEqual({
      amount: 2.5,
      unit: "tbsp",
    })
    expect(legacyOptions({ amount: "some", unit: "pats" }, "butter-converter")).toEqual({
      amount: 1,
      unit: "sticks",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "butter-converter",
      name: "Butter Converter",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.amount).toMatchObject({ type: "number", default: 1, min: 0 })
    expect(meta.fields.unit).toMatchObject({ type: "choice", default: "sticks" })
  })
})
