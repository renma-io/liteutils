import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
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

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("modulo-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("1")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Remainder",
      value: "1",
      caption: "10 mod 3 · truncated",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Dividend", value: "10" },
      { label: "Divisor", value: "3" },
      { label: "Quotient", value: "3" },
      { label: "Remainder", value: "1" },
      { label: "Identity", value: "10 = 3 × 3 + 1" },
    ])
  })

  it("shows both conventions for a negative dividend", () => {
    const truncated = computeWith(definition, { dividend: -10 })
    expect(truncated.primaryText).toBe("-1")
    const both = tableOf(truncated.blocks)
    expect(both.rows).toEqual([
      ["Truncated", "-3", "-1"],
      ["Floored", "-4", "2"],
    ])

    const floored = computeWith(definition, { dividend: -10, convention: "floored" })
    expect(floored.primaryText).toBe("2")
    expect(metricOf(floored.blocks)).toMatchObject({
      label: "Modulo",
      value: "2",
      caption: "-10 mod 3 · floored",
    })
  })

  it("handles a negative divisor", () => {
    const truncated = computeWith(definition, { divisor: -3 })
    expect(truncated.primaryText).toBe("1")
    expect(tableOf(truncated.blocks).rows).toEqual([
      ["Truncated", "-3", "1"],
      ["Floored", "-4", "-2"],
    ])
    expect(computeWith(definition, { divisor: -3, convention: "floored" }).primaryText).toBe("-2")
  })

  it("handles decimals, exact division and zero", () => {
    expect(computeWith(definition, { dividend: 7.5, divisor: 2 }).primaryText).toBe("1.5")
    expect(computeWith(definition, { dividend: 9, divisor: 3 }).primaryText).toBe("0")
    expect(computeWith(definition, { dividend: 0 }).primaryText).toBe("0")
    expect(computeWith(definition, { dividend: -0 }).primaryText).toBe("0")
    expect(computeWith(definition, { dividend: 5, divisor: 0.25 }).primaryText).toBe("0")
  })

  it("returns a notice for a zero divisor, huge values or non-finite input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "modulo-calculator",
      locale: "en-US",
    }
    for (const input of [
      { dividend: 10, divisor: 0, convention: "truncated" as const },
      { dividend: Number.NaN, divisor: 3, convention: "truncated" as const },
      { dividend: 10, divisor: Number.POSITIVE_INFINITY, convention: "truncated" as const },
      { dividend: 1e16, divisor: 3, convention: "truncated" as const },
      { dividend: 10, divisor: -1e16, convention: "floored" as const },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the division.",
      })
    }
    expect(
      definition.compute({ dividend: 10, divisor: 0, convention: "truncated" }, context).blocks[0],
    ).toMatchObject({ body: "The divisor cannot be zero." })
  })

  it("ships the modulo preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "modulo-calculator",
      name: "Modulo Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.dividend).toMatchObject({ type: "number", default: 10 })
    expect(meta.fields.divisor).toMatchObject({ type: "number", default: 3 })
  })
})
