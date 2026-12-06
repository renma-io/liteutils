import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "water-intake",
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

describe("water-intake", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Water goal: 2.8 L/day")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Water goal",
      value: "2.8 L/day",
      caption: "Temperate · 60 min/day exercise",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Base", value: "2.45 L", caption: "35 ml per kg" },
      { label: "Exercise", value: "0.35 L", caption: "350 ml per hour" },
      { label: "Climate", value: "Temperate", caption: "×1.00" },
      { label: "Cups (240 ml)", value: "11.7" },
      { label: "US fluid ounces", value: "94.7" },
      { label: "Millilitres", value: "2,800 ml" },
    ])
  })

  it("adds ten percent in a hot climate", () => {
    const hot = computeWith(definition, { climate: "hot" })
    expect(hot.primaryText).toBe("Water goal: 3.1 L/day")
    expect(metricOf(hot.blocks)).toMatchObject({
      value: "3.1 L/day",
      caption: "Hot or humid · 60 min/day exercise",
    })
    expect(statsOf(hot.blocks).items).toEqual([
      { label: "Base", value: "2.45 L", caption: "35 ml per kg" },
      { label: "Exercise", value: "0.35 L", caption: "350 ml per hour" },
      { label: "Climate", value: "Hot or humid", caption: "×1.10" },
      { label: "Cups (240 ml)", value: "12.8" },
      { label: "US fluid ounces", value: "104.1" },
      { label: "Millilitres", value: "3,080 ml" },
    ])

    const cold = computeWith(definition, { climate: "cold" })
    expect(cold.primaryText).toBe("Water goal: 2.8 L/day")
    expect(statsOf(cold.blocks).items).toContainEqual({
      label: "Climate",
      value: "Cold",
      caption: "×1.00",
    })
  })

  it("scales with weight, exercise and the largest supported values", () => {
    const smaller = computeWith(definition, { weight: 60, exercise: 30, climate: "hot" })
    expect(smaller.primaryText).toBe("Water goal: 2.5 L/day")
    expect(statsOf(smaller.blocks).items).toEqual([
      { label: "Base", value: "2.10 L", caption: "35 ml per kg" },
      { label: "Exercise", value: "0.17 L", caption: "350 ml per hour" },
      { label: "Climate", value: "Hot or humid", caption: "×1.10" },
      { label: "Cups (240 ml)", value: "10.4" },
      { label: "US fluid ounces", value: "84.6" },
      { label: "Millilitres", value: "2,503 ml" },
    ])

    const largest = computeWith(definition, { weight: 400, exercise: 600, climate: "hot" })
    expect(largest.primaryText).toBe("Water goal: 19.3 L/day")
    expect(metricOf(largest.blocks).value).toBe("19.3 L/day")
  })

  it("returns a notice for a zero weight and clamps negative exercise", () => {
    const zero = definition.compute({ weight: 0, exercise: 60, climate: "temperate" }, context)
    expect(zero.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the weight.",
      body: "Weight must be greater than zero.",
    })

    const negative = definition.compute(
      { weight: 70, exercise: -30, climate: "temperate" },
      context,
    )
    expect(negative.primaryText).toBe("Water goal: 2.5 L/day")
    expect(statsOf(negative.blocks).items).toContainEqual({
      label: "Exercise",
      value: "0.00 L",
      caption: "350 ml per hour",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("water-intake has no legacyOptions")

    expect(legacyOptions({}, "water-intake")).toEqual({
      weight: 70,
      exercise: 60,
      climate: "temperate",
    })
    expect(legacyOptions({ weight: "85", exercise: "30", climate: "hot" }, "water-intake")).toEqual(
      {
        weight: 85,
        exercise: 30,
        climate: "hot",
      },
    )
    expect(legacyOptions({ climate: "cold" }, "water-intake")).toEqual({
      weight: 70,
      exercise: 60,
      climate: "cold",
    })
    expect(
      legacyOptions({ weight: "heavy", exercise: "often", climate: "tropical" }, "water-intake"),
    ).toEqual({ weight: 70, exercise: 60, climate: "temperate" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "water-intake",
      name: "Water Goal",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.weight).toMatchObject({ type: "number", default: 70, min: 20, max: 400 })
    expect(meta.fields.exercise).toMatchObject({
      type: "number",
      default: 60,
      min: 0,
      max: 600,
    })
    expect(meta.fields.climate).toMatchObject({ type: "choice", default: "temperate" })
  })
})
