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

describe("percentage-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("50")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Result",
      value: "50",
      caption: "20% of 250",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Formula", value: "250 × 20 ÷ 100" },
      { label: "Percentage", value: "20%" },
      { label: "Value", value: "250" },
    ])
  })

  it("answers what percent one value is", () => {
    const result = computeWith(definition, { mode: "what", percent: 20, value: 250 })

    expect(result.primaryText).toBe("8%")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Percentage",
      value: "8%",
      caption: "20 is what percent of 250",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Formula", value: "20 ÷ 250 × 100" },
      { label: "Values", value: "20 of 250" },
    ])
  })

  it("finds the whole in reverse-percent mode", () => {
    const result = computeWith(definition, { mode: "reverse", percent: 20, value: 250 })

    expect(result.primaryText).toBe("1250")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Whole",
      value: "1250",
      caption: "250 is 20% of 1250",
    })
    expect(statsOf(result.blocks).items[0]).toEqual({
      label: "Formula",
      value: "250 ÷ 20% × 100",
    })
  })

  it("calculates increases, decreases and no change", () => {
    const increase = computeWith(definition, { mode: "change", from: 80, to: 100 })
    expect(increase.primaryText).toBe("25%")
    expect(metricOf(increase.blocks)).toMatchObject({
      label: "Change",
      value: "25%",
      caption: "From 80 to 100 · increase",
    })
    expect(statsOf(increase.blocks).items).toEqual([
      { label: "Direction", value: "increase" },
      { label: "Formula", value: "(100 − 80) ÷ |80| × 100" },
    ])

    expect(computeWith(definition, { mode: "change", from: 100, to: 80 }).primaryText).toBe("-20%")
    expect(computeWith(definition, { mode: "change", from: 80, to: 80 }).primaryText).toBe("0%")
    expect(
      statsOf(computeWith(definition, { mode: "change", from: 80, to: 80 }).blocks).items[0]?.value,
    ).toBe("no change")
  })

  it("returns a notice for a zero denominator", () => {
    expect(computeWith(definition, { mode: "change", from: 0, to: 10 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the starting value.",
      body: "The starting value cannot be zero.",
    })
    expect(
      computeWith(definition, { mode: "what", percent: 10, value: 0 }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the whole.",
      body: "The whole cannot be zero.",
    })
    expect(
      computeWith(definition, { mode: "reverse", percent: 0, value: 10 }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the percent.",
      body: "The percent cannot be zero.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("percentage-calculator has no legacyOptions")

    expect(legacyOptions({}, "percentage-calculator")).toEqual({
      mode: "of",
      percent: 20,
      value: 250,
      from: 80,
      to: 100,
    })
    expect(
      legacyOptions(
        { mode: "change", percent: "12.5", value: "80", from: "100", to: "125" },
        "percentage-calculator",
      ),
    ).toEqual({ mode: "change", percent: 12.5, value: 80, from: 100, to: 125 })
    expect(
      legacyOptions(
        { mode: "bogus", percent: "none", value: "many", from: "few", to: "lots" },
        "percentage-calculator",
      ),
    ).toEqual({ mode: "of", percent: 20, value: 250, from: 80, to: 100 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "percentage-calculator",
      name: "Percentage Calculator",
      category: "utilities",
      alsoIn: ["business"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "of" })
    expect(meta.fields.percent).toMatchObject({
      type: "number",
      default: 20,
      visibleWhen: { field: "mode", is: ["of", "what", "reverse"] },
    })
    expect(meta.fields.from).toMatchObject({
      type: "number",
      default: 80,
      visibleWhen: { field: "mode", is: ["change"] },
    })

    expect(meta.presets[1]).toMatchObject({
      slug: "percentage-change",
      name: "Percentage Change",
      category: "utilities",
      locked: { mode: "change" },
      defaults: { from: 80, to: 100 },
    })
    expect(meta.presets[1]?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("runs the Percentage Change preset from its locked change mode", () => {
    const results = runPresetDefaults(definition)
    const result = results[1]
    if (result === undefined) throw new Error("the Percentage Change preset produced no result")
    expect(result.primaryText).toBe("25%")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Change",
      value: "25%",
      caption: "From 80 to 100 · increase",
    })
  })
})
