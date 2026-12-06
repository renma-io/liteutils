import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "waist-to-height",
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

describe("waist-to-height", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Waist-to-height ratio: 0.46")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Waist-to-height ratio",
      value: "0.46",
      caption: "Healthy · 0.40–0.49",
    })
    expect(statsOf(result.blocks).items).toEqual([
      {
        label: "Risk band",
        value: "Healthy (0.40–0.49)",
        caption: "Within the common healthy band.",
      },
      { label: "Waist", value: "80 cm" },
      { label: "Height", value: "175 cm" },
      { label: "Healthy waist range", value: "70.0–85.8 cm" },
      { label: "0.50 target", value: "87.5 cm" },
    ])
  })

  it("reports the ratio and band for a larger waist", () => {
    const result = computeWith(definition, { waist: 90, height: 180 })
    expect(result.primaryText).toBe("Waist-to-height ratio: 0.50")
    expect(metricOf(result.blocks)).toMatchObject({
      value: "0.50",
      caption: "Increased · 0.50–0.59",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Risk band",
      value: "Increased (0.50–0.59)",
      caption: "Above the common 0.50 target.",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "0.50 target",
      value: "90.0 cm",
    })
  })

  it("keeps the legacy band boundaries", () => {
    const cases = [
      { waist: 60, expected: "0.34", band: "Under", range: "below 0.40" },
      { waist: 70, expected: "0.40", band: "Healthy", range: "0.40–0.49" },
      { waist: 87.5, expected: "0.50", band: "Increased", range: "0.50–0.59" },
      { waist: 105, expected: "0.60", band: "High", range: "0.60+" },
    ] as const

    for (const fixture of cases) {
      const result = computeWith(definition, { waist: fixture.waist })
      expect(metricOf(result.blocks), fixture.expected).toMatchObject({
        value: fixture.expected,
        caption: `${fixture.band} · ${fixture.range}`,
      })
      expect(statsOf(result.blocks).items[0], fixture.band).toMatchObject({
        value: `${fixture.band} (${fixture.range})`,
      })
    }
  })

  it("returns a notice for a zero or non-finite measurement", () => {
    const zeroWaist = definition.compute({ waist: 0, height: 175 }, context)
    expect(zeroWaist.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the waist.",
      body: "Waist must be greater than zero.",
    })

    const zeroHeight = definition.compute({ waist: 80, height: 0 }, context)
    expect(zeroHeight.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the height.",
      body: "Height must be greater than zero.",
    })

    const huge = computeWith(definition, { waist: 250, height: 100 })
    expect(huge.primaryText).toBe("Waist-to-height ratio: 2.50")
    expect(metricOf(huge.blocks).caption).toBe("High · 0.60+")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("waist-to-height has no legacyOptions")

    expect(legacyOptions({}, "waist-to-height")).toEqual({ waist: 80, height: 175 })
    expect(legacyOptions({ waist: "90", height: "180" }, "waist-to-height")).toEqual({
      waist: 90,
      height: 180,
    })
    expect(legacyOptions({ waist: "wide", height: "" }, "waist-to-height")).toEqual({
      waist: 80,
      height: 175,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "waist-to-height",
      name: "Waist Ratio",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.waist).toMatchObject({ type: "number", default: 80, min: 30, max: 250 })
    expect(meta.fields.height).toMatchObject({ type: "number", default: 175, min: 100, max: 250 })
  })
})
