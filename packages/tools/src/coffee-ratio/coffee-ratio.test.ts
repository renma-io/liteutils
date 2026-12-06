import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "coffee-ratio",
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

describe("coffee-ratio", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("18 g coffee + 288 g water")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Water",
      value: "288 g",
      caption: "18 g coffee at 1:16",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Coffee", value: "18 g" },
      { label: "Water", value: "288 g" },
      { label: "Brew ratio", value: "1:16" },
      { label: "Water volume", value: "≈ 288 ml" },
    ])
  })

  it("solves for water from another ratio and coffee weight", () => {
    const result = computeWith(definition, { coffee: 20, ratio: "1:15", water: 0 })

    expect(result.primaryText).toBe("20 g coffee + 300 g water")
    expect(metricOf(result.blocks).value).toBe("300 g")
    expect(metricOf(result.blocks).caption).toBe("20 g coffee at 1:15")
  })

  it("keeps a set water target and falls back to 1:16 for a malformed ratio", () => {
    const target = computeWith(definition, { coffee: 18, ratio: "1:16", water: 300 })
    expect(target.primaryText).toBe("18 g coffee + 300 g water")
    expect(metricOf(target.blocks).value).toBe("300 g")

    const malformed = computeWith(definition, { coffee: 18, ratio: "strong", water: 0 })
    expect(malformed.primaryText).toBe("18 g coffee + 288 g water")

    const zero = computeWith(definition, { coffee: 0, ratio: "1:0", water: 0 })
    expect(zero.primaryText).toBe("0 g coffee + 0 g water")
  })

  it("clamps negative weights and keeps a large ratio finite", () => {
    const clamped = definition.compute({ coffee: -1, ratio: "2:30", water: -1 }, context)
    expect(clamped.primaryText).toBe("0 g coffee + 0 g water")

    const large = computeWith(definition, { coffee: 18, ratio: "1:20", water: 0 })
    expect(large.primaryText).toBe("18 g coffee + 360 g water")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("coffee-ratio has no legacyOptions")

    expect(legacyOptions({}, "coffee-ratio")).toEqual({ coffee: 18, ratio: "1:16", water: 0 })
    expect(legacyOptions({ coffee: "22", ratio: "1:17", water: "400" }, "coffee-ratio")).toEqual({
      coffee: 22,
      ratio: "1:17",
      water: 400,
    })
    expect(legacyOptions({ coffee: "lots", water: "some" }, "coffee-ratio")).toEqual({
      coffee: 18,
      ratio: "1:16",
      water: 0,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "coffee-ratio",
      name: "Coffee Ratio Calculator",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.coffee).toMatchObject({ type: "number", default: 18, min: 0 })
    expect(meta.fields.ratio).toMatchObject({ type: "text", default: "1:16" })
    expect(meta.fields.water).toMatchObject({ type: "number", default: 0, min: 0 })
  })
})
