import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "brine-calculator",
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

describe("brine-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("50 g salt · 5% wet brine")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Salt",
      value: "50 g",
      caption: "5% salt by water weight · 1 L water",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Water", value: "1 L" },
      { label: "Salt percentage", value: "5%" },
    ])
  })

  it("adds the food weight to a wet brine without changing the salt base", () => {
    const result = computeWith(definition, {
      mode: "wet",
      water: 2,
      salt: 3,
      food: 1000,
    })

    expect(result.primaryText).toBe("60 g salt · 3% wet brine")
    expect(metricOf(result.blocks).caption).toBe("3% salt by water weight · 2 L water")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Water", value: "2 L" },
      { label: "Salt percentage", value: "3%" },
      { label: "Food", value: "1000 g" },
    ])
  })

  it("measures a dry brine against the food weight", () => {
    const result = computeWith(definition, {
      mode: "dry",
      water: 1,
      salt: 2.5,
      food: 1000,
    })

    expect(result.primaryText).toBe("25 g salt · 2.5% dry brine")
    expect(metricOf(result.blocks)).toMatchObject({
      value: "25 g",
      caption: "2.5% salt by food weight · 1000 g food",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Food", value: "1000 g" },
      { label: "Salt percentage", value: "2.5%" },
      { label: "Brine type", value: "Dry" },
    ])
  })

  it("asks for food weight in a dry brine and clamps negative water and food", () => {
    expect(
      computeWith(definition, { mode: "dry", water: 1, salt: 5, food: 0 }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add the food weight.",
      body: "A dry brine needs the food weight to calculate the salt.",
    })

    const clamped = definition.compute(
      { mode: "wet", water: -1, salt: 5, food: -100 },
      context,
    )
    expect(clamped.primaryText).toBe("0 g salt · 5% wet brine")
    expect(metricOf(clamped.blocks).caption).toContain("0 L water")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("brine-calculator has no legacyOptions")

    expect(legacyOptions({}, "brine-calculator")).toEqual({
      mode: "wet",
      water: 1,
      salt: 5,
      food: 0,
    })
    expect(
      legacyOptions({ mode: "dry", water: "2", salt: "3.5", food: "1200" }, "brine-calculator"),
    ).toEqual({ mode: "dry", water: 2, salt: 3.5, food: 1200 })
    expect(
      legacyOptions(
        { mode: "sweet", water: "lots", salt: "salty", food: "heavy" },
        "brine-calculator",
      ),
    ).toEqual({ mode: "wet", water: 1, salt: 5, food: 0 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "brine-calculator",
      name: "Brine Calculator",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "wet" })
    expect(meta.fields.water).toMatchObject({ type: "number", default: 1, min: 0 })
    expect(meta.fields.salt).toMatchObject({ type: "number", default: 5, min: 0.1, max: 30 })
    expect(meta.fields.food).toMatchObject({ type: "number", default: 0, min: 0 })
  })
})
