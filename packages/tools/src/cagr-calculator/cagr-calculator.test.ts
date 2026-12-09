import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { cagrSummary, doublingSummary } from "./growth.ts"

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

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("cagr-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const cagr = results[0]
    const rule = results[1]
    if (cagr === undefined || rule === undefined) throw new Error("a preset produced no result")

    expect(metricOf(cagr.blocks)).toMatchObject({
      label: "CAGR",
      value: "14.8698%",
      caption: "10,000 → 20,000 over 5 years",
    })
    expect(statsOf(cagr.blocks).items).toContainEqual({ label: "Total growth", value: "100%" })
    expect(statsOf(cagr.blocks).items).toContainEqual({ label: "Ending multiple", value: "2×" })
    expect(tableOf(cagr.blocks).rows.at(-1)?.[1]).toBe("20,000")

    expect(metricOf(rule.blocks)).toMatchObject({
      label: "Rule of 72 estimate",
      value: "9 years",
      caption: "At 8% a year · 72 ÷ rate",
    })
    expect(rule.primaryText).toBe("9 years")
  })

  it("computes the compound annual growth rate from known values", () => {
    const doubled = cagrSummary(10_000, 20_000, 5)
    expect(doubled.cagr).toBeCloseTo(0.148698354997035, 12)
    expect(doubled.totalGrowth).toBe(1)
    expect(doubled.multiple).toBe(2)
    expect(doubled.exactDoublingYears).toBeCloseTo(5, 10)

    const tenPercent = cagrSummary(1000, 1610.51, 5)
    expect(tenPercent.cagr).toBeCloseTo(0.1, 12)
    const declining = cagrSummary(1000, 500, 10)
    expect(declining.cagr).toBeCloseTo(-0.0669670084631925, 12)
    expect(declining.totalGrowth).toBe(-0.5)
    expect(declining.ruleOf72Years).toBeNull()
  })

  it("compares the rule of 72 with the exact doubling time", () => {
    const eight = doublingSummary(8)
    expect(eight.ruleYears).toBe(9)
    expect(eight.exactYears).toBeCloseTo(9.006468342, 10)
    expect(eight.difference).toBeCloseTo(0.006468342, 10)
    expect(eight.nearest.map((row) => row.rate)).toEqual([6, 7, 8, 9, 10])

    const ten = doublingSummary(10)
    expect(ten.ruleYears).toBe(7.2)
    expect(ten.exactYears).toBeCloseTo(7.272540897341714, 12)
  })

  it("shows the chosen mode and the nearby-rate table", () => {
    const rule = computeWith(definition, { mode: "doubling", rate: 6 })
    expect(metricOf(rule.blocks).value).toBe("12 years")
    expect(statsOf(rule.blocks).items[0]).toEqual({
      label: "Exact doubling time",
      value: "11.8957 years",
    })
    expect(tableOf(rule.blocks).rows).toHaveLength(5)

    const cagr = computeWith(definition, { mode: "cagr", start: 1000, end: 1610.51, years: 5 })
    expect(metricOf(cagr.blocks).value).toBe("10%")
    expect(tableOf(cagr.blocks).rows).toHaveLength(5)
  })

  it("returns a notice for zero, negative, missing or non-finite values", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "cagr-calculator",
      locale: "en-US",
    }
    for (const input of [
      { mode: "cagr" as const, start: 0, end: 2, years: 5, rate: 8 },
      { mode: "cagr" as const, start: -1, end: 2, years: 5, rate: 8 },
      { mode: "cagr" as const, start: 1, end: 2, years: 0, rate: 8 },
      { mode: "cagr" as const, start: 1, end: Number.NaN, years: 5, rate: 8 },
      { mode: "doubling" as const, start: 1, end: 2, years: 5, rate: 0 },
      { mode: "doubling" as const, start: 1, end: 2, years: 5, rate: -5 },
      { mode: "doubling" as const, start: 1, end: 2, years: 5, rate: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the growth figures.",
      })
    }
  })

  it("ships both inventory presets with complete copy and locked modes", () => {
    expect(definition.meta).toBe(meta)
    expect(
      meta.presets.map((preset) => ({
        slug: preset.slug,
        name: preset.name,
        category: preset.category,
      })),
    ).toEqual([
      { slug: "cagr-calculator", name: "CAGR Calculator", category: "utilities" },
      { slug: "rule-of-72", name: "Rule of 72", category: "utilities" },
    ])
    expect(meta.presets[0]).toMatchObject({ locked: { mode: "cagr" } })
    expect(meta.presets[1]).toMatchObject({ locked: { mode: "doubling" } })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
    expect(meta.output).toBe("text")
  })
})
