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

describe("tdee-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("2,759 kcal/day")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "TDEE",
      value: "2,759 kcal/day",
      caption: "Moderate activity ×1.55 · BMR 1,780 kcal/day",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "BMR (Mifflin-St Jeor)", value: "1,780 kcal/day" },
      { label: "Activity", value: "Moderate ×1.55" },
      { label: "Inputs", value: "male, 30 years, 180 cm, 80 kg" },
    ])
  })

  it("matches a known female active case", () => {
    const result = computeWith(definition, {
      sex: "female",
      age: 42,
      height: 165,
      weight: 60,
      activity: "active",
    })

    expect(result.primaryText).toBe("2,174 kcal/day")
    expect(metricOf(result.blocks)).toMatchObject({
      value: "2,174 kcal/day",
      caption: "Active activity ×1.73 · BMR 1,260 kcal/day",
    })
    expect(statsOf(result.blocks).items[2]).toEqual({
      label: "Inputs",
      value: "female, 42 years, 165 cm, 60 kg",
    })
  })

  it("returns a notice for a fractional age instead of throwing", () => {
    const result = computeWith(definition, { age: 30.5 })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the age.",
    })
    expect(result.primaryText).toBeUndefined()
  })

  it("maps every legacy activity id and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("tdee-calculator has no legacyOptions")

    expect(legacyOptions({}, "tdee-calculator")).toEqual({
      sex: "male",
      age: 30,
      height: 180,
      weight: 80,
      activity: "moderate",
    })
    expect(
      legacyOptions(
        { sex: "female", age: "42", height: "165", weight: "60", activity: "very-active" },
        "tdee-calculator",
      ),
    ).toEqual({ sex: "female", age: 42, height: 165, weight: 60, activity: "very-active" })
    expect(
      legacyOptions(
        { sex: "other", age: "old", height: "tall", weight: "heavy", activity: "bogus" },
        "tdee-calculator",
      ),
    ).toEqual({ sex: "male", age: 30, height: 180, weight: 80, activity: "moderate" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "tdee-calculator",
      name: "TDEE Calculator",
      category: "health",
      alsoIn: ["utilities"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.sex).toMatchObject({ type: "choice", default: "male" })
    expect(meta.fields.activity).toMatchObject({ type: "choice", default: "moderate" })
  })
})
