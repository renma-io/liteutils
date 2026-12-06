import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "savings-goal",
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

describe("savings-goal", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$132.42")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Monthly contribution",
      value: "$132.42",
      caption: "To reach $10,000.00 in 5 years at 4.00%",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Target", value: "$10,000.00 in 5 years" },
      { label: "Starting balance", value: "$1,000.00" },
      { label: "Your contributions", value: "$7,944.92" },
      { label: "Interest on savings", value: "$221.00" },
      { label: "Interest on contributions", value: "$834.08" },
      { label: "Interest earned", value: "$1,055.08" },
      { label: "Projected balance", value: "$10,000.00" },
    ])
    expect(result.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Contribute at the end of each month.",
    })
  })

  it("uses simple division when the annual rate is zero", () => {
    const result = computeWith(definition, { annualRate: 0 })

    expect(result.primaryText).toBe("$150.00")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Target", value: "$10,000.00 in 5 years" },
      { label: "Starting balance", value: "$1,000.00" },
      { label: "Your contributions", value: "$9,000.00" },
      { label: "Interest on savings", value: "$0.00" },
      { label: "Interest on contributions", value: "$0.00" },
      { label: "Interest earned", value: "$0.00" },
      { label: "Projected balance", value: "$10,000.00" },
    ])
  })

  it("asks for no contribution when the target is already covered", () => {
    const result = computeWith(definition, { current: 10_000 })

    expect(result.primaryText).toBe("$0.00")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Target", value: "$10,000.00 in 5 years" },
      { label: "Starting balance", value: "$10,000.00" },
      { label: "Your contributions", value: "$0.00" },
      { label: "Interest on savings", value: "$2,209.97" },
      { label: "Interest on contributions", value: "$0.00" },
      { label: "Interest earned", value: "$2,209.97" },
      { label: "Projected balance", value: "$12,209.97" },
    ])
    expect(result.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "No extra monthly saving needed.",
    })
  })

  it("rounds a short plan to one month and rejects zero or negative inputs", () => {
    expect(computeWith(definition, { current: 0, years: 0.1 }).primaryText).toBe("$10,000.00")
    expect(
      definition.compute({ target: 0, current: 1000, annualRate: 4, years: 5 }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the target.",
      body: "Enter a savings target above zero.",
    })
    expect(
      definition.compute({ target: 10_000, current: -1, annualRate: 4, years: 5 }, context)
        .blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the current savings.",
      body: "Current savings cannot be negative.",
    })
    expect(
      definition.compute({ target: 10_000, current: 1000, annualRate: -1, years: 5 }, context)
        .blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the annual rate.",
      body: "The annual rate cannot be negative.",
    })
    expect(
      definition.compute({ target: 10_000, current: 1000, annualRate: 4, years: 0.01 }, context)
        .blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the years.",
      body: "Enter at least one month to save.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("savings-goal has no legacyOptions")

    expect(legacyOptions({}, "savings-goal")).toEqual({
      target: 10_000,
      current: 1000,
      annualRate: 4,
      years: 5,
    })
    expect(
      legacyOptions(
        { target: "25000", current: "500", annualRate: "6.5", years: "10" },
        "savings-goal",
      ),
    ).toEqual({ target: 25_000, current: 500, annualRate: 6.5, years: 10 })
    expect(
      legacyOptions(
        { target: "lots", current: "none", annualRate: "high", years: "forever" },
        "savings-goal",
      ),
    ).toEqual({ target: 10_000, current: 1000, annualRate: 4, years: 5 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "savings-goal",
      name: "Savings Goal Calculator",
      category: "business",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.target).toMatchObject({ type: "number", default: 10_000, min: 1 })
    expect(meta.fields.current).toMatchObject({ type: "number", default: 1000, min: 0 })
    expect(meta.fields.annualRate).toMatchObject({ type: "number", default: 4, min: 0 })
    expect(meta.fields.years).toMatchObject({ type: "number", default: 5, min: 0.1, max: 100 })
  })
})
