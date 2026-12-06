import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "macro-calculator",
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

describe("macro-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("165 g protein / 220 g carbs / 73 g fat")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Daily macros",
      value: "165 / 220 / 73 g",
      caption: "2,200 kcal · 30% / 40% / 30%",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Protein", value: "165 g", caption: "30% · 660 kcal" },
      { label: "Carbs", value: "220 g", caption: "40% · 880 kcal" },
      { label: "Fat", value: "73 g", caption: "30% · 660 kcal" },
    ])
  })

  it("converts a 1,800 kcal 40/30/30 split", () => {
    const result = computeWith(definition, { calories: 1800, protein: 40, carbs: 30, fat: 30 })
    expect(result.primaryText).toBe("180 g protein / 135 g carbs / 60 g fat")
    expect(metricOf(result.blocks).caption).toBe("1,800 kcal · 40% / 30% / 30%")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Protein", value: "180 g", caption: "40% · 720 kcal" },
      { label: "Carbs", value: "135 g", caption: "30% · 540 kcal" },
      { label: "Fat", value: "60 g", caption: "30% · 540 kcal" },
    ])
  })

  it("accepts a decimal split that adds up to 100", () => {
    const result = computeWith(definition, {
      calories: 2400,
      protein: 33.3,
      carbs: 33.3,
      fat: 33.4,
    })
    expect(result.primaryText).toBe("200 g protein / 200 g carbs / 89 g fat")
    expect(statsOf(result.blocks).items[2]).toEqual({
      label: "Fat",
      value: "89 g",
      caption: "33.4% · 802 kcal",
    })
  })

  it("returns a notice for zero calories, an incomplete split and impossible percentages", () => {
    const noCalories = definition.compute(
      { calories: 0, protein: 30, carbs: 40, fat: 30 },
      context,
    )
    expect(noCalories.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the calories.",
      body: "Calories must be greater than zero.",
    })

    const incomplete = computeWith(definition, { protein: 25, carbs: 40, fat: 30 })
    expect(incomplete.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the split.",
      body: "Protein, carbs, and fat must add up to 100%. They add up to 95%.",
    })

    const negative = definition.compute(
      { calories: 2200, protein: -10, carbs: 60, fat: 50 },
      context,
    )
    expect(negative.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Each macro percentage must be between 0 and 100.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("macro-calculator has no legacyOptions")

    expect(legacyOptions({}, "macro-calculator")).toEqual({
      calories: 2200,
      protein: 30,
      carbs: 40,
      fat: 30,
    })
    expect(
      legacyOptions(
        { calories: "1800", protein: "40", carbs: "30", fat: "30" },
        "macro-calculator",
      ),
    ).toEqual({ calories: 1800, protein: 40, carbs: 30, fat: 30 })
    expect(
      legacyOptions(
        { calories: "lots", protein: "some", carbs: "more", fat: "rest" },
        "macro-calculator",
      ),
    ).toEqual({ calories: 2200, protein: 30, carbs: 40, fat: 30 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "macro-calculator",
      name: "Macro Calculator",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.calories).toMatchObject({ type: "number", default: 2200, min: 1 })
    expect(meta.fields.protein).toMatchObject({ type: "number", default: 30, min: 0, max: 100 })
  })
})
