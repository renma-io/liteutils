import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "cooking-time",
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

describe("cooking-time", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Chicken 1.5 kg at 200 °C: 75–90 min")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Cook time",
      value: "75–90 min",
      caption: "Chicken · 1.5 kg at 200 °C",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Food", value: "Chicken" },
      { label: "Weight", value: "1.5 kg" },
      { label: "Oven", value: "200 °C" },
      { label: "Safe internal temperature", value: "74 °C" },
    ])
  })

  it("scales the range by weight for beef and turkey", () => {
    const beef = computeWith(definition, { food: "beef", weight: 2, temperature: 180 })
    expect(beef.primaryText).toBe("Beef roast 2 kg at 180 °C: 50–60 min")
    expect(metricOf(beef.blocks).value).toBe("50–60 min")
    expect(statsOf(beef.blocks).items[3]).toEqual({
      label: "Safe internal temperature",
      value: "63 °C",
    })

    const turkey = computeWith(definition, { food: "turkey", weight: 5, temperature: 160 })
    expect(turkey.primaryText).toBe("Turkey 5 kg at 160 °C: 200–225 min")
  })

  it("handles a small salmon fillet and falls back to chicken for an unknown food", () => {
    const salmon = computeWith(definition, { food: "salmon", weight: 0.5, temperature: 200 })
    expect(salmon.primaryText).toBe("Salmon 0.5 kg at 200 °C: 9–11 min")
    expect(metricOf(salmon.blocks).caption).toBe("Salmon · 0.5 kg at 200 °C")

    const unknown = definition.compute(
      { food: "duck" as "chicken", weight: 1.5, temperature: 200 },
      context,
    )
    expect(unknown.primaryText).toBe("Chicken 1.5 kg at 200 °C: 75–90 min")
  })

  it("clamps a tiny weight to the legacy minimum", () => {
    const result = definition.compute({ food: "chicken", weight: 0, temperature: 200 }, context)
    expect(result.primaryText).toBe("Chicken 0.1 kg at 200 °C: 5–6 min")
    expect(metricOf(result.blocks).value).toBe("5–6 min")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("cooking-time has no legacyOptions")

    expect(legacyOptions({}, "cooking-time")).toEqual({
      food: "chicken",
      weight: 1.5,
      temperature: 200,
    })
    expect(
      legacyOptions({ food: "lamb", weight: "2.2", temperature: "180" }, "cooking-time"),
    ).toEqual({ food: "lamb", weight: 2.2, temperature: 180 })
    expect(
      legacyOptions({ food: "duck", weight: "heavy", temperature: "hot" }, "cooking-time"),
    ).toEqual({ food: "chicken", weight: 1.5, temperature: 200 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "cooking-time",
      name: "Cooking Time Calculator",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.food).toMatchObject({ type: "choice", default: "chicken" })
    expect(meta.fields.weight).toMatchObject({ type: "number", default: 1.5, min: 0.1 })
    expect(meta.fields.temperature).toMatchObject({
      type: "number",
      default: 200,
      min: 80,
      max: 250,
    })
  })
})
