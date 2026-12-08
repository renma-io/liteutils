import { describe, expect, it } from "vitest"
import type { ChartBlock, MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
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

const chartOf = (blocks: ReadonlyArray<{ readonly kind: string }>): ChartBlock => {
  const block = blocks.find((candidate) => candidate.kind === "chart")
  if (block?.kind !== "chart") throw new Error("the result has no chart block")
  return block as ChartBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("loan-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) {
      expect(result.primaryText).toBe("$1,798.65")
      expect(metricOf(result.blocks).value).toBe("$1,798.65")
    }
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$1,798.65")
    expect(metricOf(result.blocks)).toEqual({
      kind: "metric",
      label: "Monthly payment",
      value: "$1,798.65",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Total interest", value: "$347,514.57" },
      { label: "Total paid", value: "$647,514.57" },
      { label: "Payoff", value: "30 years" },
    ])
    expect(chartOf(result.blocks).categories).toHaveLength(30)
    expect(tableOf(result.blocks).rows).toHaveLength(12)
    expect(tableOf(result.blocks).rows[0]).toEqual([
      "1",
      "$1,798.65",
      "$1,500.00",
      "$298.65",
      "$299,701.35",
    ])
  })

  it("matches a known ten-year loan", () => {
    const result = computeWith(definition, {
      principal: 100_000,
      annualRate: 5,
      years: 10,
      extraPayment: 0,
    })

    expect(result.primaryText).toBe("$1,060.66")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Total interest", value: "$27,278.62" },
      { label: "Total paid", value: "$127,278.62" },
      { label: "Payoff", value: "10 years" },
    ])
  })

  it("shows the interest saved and the earlier payoff for an extra payment", () => {
    const result = computeWith(definition, { extraPayment: 200 })
    const stats = statsOf(result.blocks).items

    expect(stats).toEqual([
      { label: "Total interest", value: "$256,341.13" },
      { label: "Total paid", value: "$556,341.13" },
      { label: "Payoff", value: "23 years 3 months" },
      { label: "Interest saved", value: "$91,173.43" },
      { label: "Paid off sooner", value: "6 years 9 months" },
    ])
  })

  it("handles a zero-rate loan without an interest charge", () => {
    const result = computeWith(definition, {
      principal: 1000,
      annualRate: 0,
      years: 1,
      extraPayment: 0,
    })

    expect(result.primaryText).toBe("$83.33")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Total interest", value: "$0.00" },
      { label: "Total paid", value: "$1,000.00" },
      { label: "Payoff", value: "1 year" },
    ])
    expect(chartOf(result.blocks).categories).toEqual(["Y1"])
  })

  it("handles the shortest whole-month term", () => {
    const result = computeWith(definition, { years: 0.1 })

    expect(result.primaryText).toBe("$301,500.00")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Total interest", value: "$1,500.00" },
      { label: "Total paid", value: "$301,500.00" },
      { label: "Payoff", value: "1 month" },
    ])
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("loan-calculator has no legacyOptions")

    expect(legacyOptions({}, "loan-calculator")).toEqual({
      principal: 300_000,
      annualRate: 6,
      years: 30,
      extraPayment: 0,
    })
    expect(
      legacyOptions(
        { principal: "250000", annualRate: "4.5", years: "15", extraPayment: "100" },
        "loan-calculator",
      ),
    ).toEqual({ principal: 250_000, annualRate: 4.5, years: 15, extraPayment: 100 })
    expect(
      legacyOptions({ principal: "abc", annualRate: "x", years: "" }, "loan-calculator"),
    ).toEqual({ principal: 300_000, annualRate: 6, years: 30, extraPayment: 0 })
  })

  it("adds the EMI and mortgage inventory presets", () => {
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "loan-calculator",
      "emi-calculator",
      "mortgage-calculator",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Loan Calculator",
      "EMI Calculator",
      "Mortgage Calculator",
    ])
    expect(meta.presets.map((preset) => preset.category)).toEqual([
      "business",
      "utilities",
      "utilities",
    ])
    expect(meta.presets[2]?.alsoIn).toEqual(["business"])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
    expect(meta.presets[1]?.copy.howTo).toHaveLength(3)
    expect(meta.presets[2]?.copy.howTo).toHaveLength(3)
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "loan-calculator",
      name: "Loan Calculator",
      category: "business",
      alsoIn: ["utilities"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.principal).toMatchObject({ type: "number", default: 300_000, min: 1 })
    expect(meta.fields.annualRate).toMatchObject({ type: "number", default: 6, min: 0 })
    expect(meta.fields.years).toMatchObject({ type: "number", default: 30, min: 0.1, max: 100 })
    expect(meta.fields.extraPayment).toMatchObject({ type: "number", default: 0, min: 0 })
  })
})
