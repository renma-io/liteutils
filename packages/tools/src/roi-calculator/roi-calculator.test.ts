import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "roi-calculator",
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

describe("roi-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("50.00%")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "ROI",
      value: "50.00%",
      caption: "$500.00 gain on $1,000.00",
      tone: "good",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Gain/loss", value: "$500.00", tone: "good" },
      { label: "Annualized ROI", value: "14.47%" },
      { label: "Holding period", value: "3 years" },
    ])
  })

  it("compound-annualizes a five-year investment", () => {
    const result = computeWith(definition, { initial: 2000, final: 3000, years: 5 })

    expect(result.primaryText).toBe("50.00%")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Gain/loss", value: "$1,000.00", tone: "good" },
      { label: "Annualized ROI", value: "8.45%" },
      { label: "Holding period", value: "5 years" },
    ])
  })

  it("reports a loss and a total write-off", () => {
    const loss = computeWith(definition, { initial: 1000, final: 500, years: 2 })
    expect(loss.primaryText).toBe("-50.00%")
    expect(metricOf(loss.blocks)).toMatchObject({ tone: "bad" })
    expect(statsOf(loss.blocks).items).toEqual([
      { label: "Gain/loss", value: "-$500.00", tone: "bad" },
      { label: "Annualized ROI", value: "-29.29%" },
      { label: "Holding period", value: "2 years" },
    ])

    const lost = computeWith(definition, { initial: 1000, final: 0, years: 3 })
    expect(lost.primaryText).toBe("-100.00%")
    expect(statsOf(lost.blocks).items[1]?.value).toBe("-100.00%")
  })

  it("returns a notice for a zero investment, a negative final value or a zero period", () => {
    expect(
      definition.compute({ initial: 0, final: 1500, years: 3 }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the initial investment.",
      body: "Initial investment must be above zero.",
    })
    expect(
      definition.compute({ initial: 1000, final: -1, years: 3 }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the final value.",
      body: "Final value cannot be negative.",
    })
    expect(
      definition.compute({ initial: 1000, final: 1500, years: 0 }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the holding period.",
      body: "Holding period must be above zero.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("roi-calculator has no legacyOptions")

    expect(legacyOptions({}, "roi-calculator")).toEqual({
      initial: 1000,
      final: 1500,
      years: 3,
    })
    expect(legacyOptions({ initial: "2000", final: "3000", years: "5" }, "roi-calculator")).toEqual(
      { initial: 2000, final: 3000, years: 5 },
    )
    expect(
      legacyOptions({ initial: "none", final: "many", years: "forever" }, "roi-calculator"),
    ).toEqual({ initial: 1000, final: 1500, years: 3 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "roi-calculator",
      name: "ROI Calculator",
      category: "business",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.initial).toMatchObject({ type: "number", default: 1000, min: 0.01 })
    expect(meta.fields.final).toMatchObject({ type: "number", default: 1500, min: 0 })
    expect(meta.fields.years).toMatchObject({ type: "number", default: 3, min: 0.1, max: 100 })
  })
})
