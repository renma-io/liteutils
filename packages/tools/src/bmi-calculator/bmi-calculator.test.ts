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

describe("bmi-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("22.9")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "BMI",
      value: "22.9",
      tone: "good",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Band", value: "Healthy range", tone: "good" },
      { label: "Healthy weight for this height", value: "56.7–76.3 kg (124.9–168.1 lb)" },
    ])
  })

  it("matches a known imperial height and weight", () => {
    const result = computeWith(definition, {
      units: "imperial",
      height: 69,
      weight: 154,
    })

    expect(result.primaryText).toBe("22.7")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Band", value: "Healthy range", tone: "good" },
      { label: "Healthy weight for this height", value: "125.3–168.6 lb (56.8–76.5 kg)" },
    ])
  })

  it("reports the underweight and obesity bands", () => {
    const under = computeWith(definition, { height: 175, weight: 56 })
    const obesity = computeWith(definition, { height: 175, weight: 92 })

    expect(metricOf(under.blocks)).toMatchObject({ value: "18.3", tone: "warn" })
    expect(statsOf(under.blocks).items[0]?.value).toBe("Underweight")
    expect(metricOf(obesity.blocks)).toMatchObject({ value: "30.0", tone: "bad" })
    expect(statsOf(obesity.blocks).items[0]?.value).toBe("Obesity")
  })

  it("returns a notice for heights and weights outside the legacy safety range", () => {
    expect(computeWith(definition, { height: 1 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the height.",
    })
    expect(computeWith(definition, { height: 175, weight: 1 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the weight.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("bmi-calculator has no legacyOptions")

    expect(legacyOptions({}, "bmi-calculator")).toEqual({
      units: "metric",
      height: 175,
      weight: 70,
    })
    expect(
      legacyOptions({ units: "imperial", height: "69", weight: "154" }, "bmi-calculator"),
    ).toEqual({ units: "imperial", height: 69, weight: 154 })
    expect(legacyOptions({ units: "bogus", height: "tall" }, "bmi-calculator")).toEqual({
      units: "metric",
      height: 175,
      weight: 70,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "bmi-calculator",
      name: "BMI Calculator",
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
    expect(meta.fields.units).toMatchObject({ type: "choice", default: "metric" })
    expect(meta.fields.height).toMatchObject({ type: "number", default: 175, min: 1, max: 300 })
    expect(meta.fields.weight).toMatchObject({ type: "number", default: 70, min: 1, max: 1000 })
  })
})
