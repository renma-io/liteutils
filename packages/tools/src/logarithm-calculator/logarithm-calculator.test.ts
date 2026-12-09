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

describe("logarithm-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("3")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Logarithm",
      value: "3",
      caption: "log₁₀(1,000)",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Exponential check",
      value: "1,000",
    })
    expect(tableOf(result.blocks).rows[0]).toEqual(["0", "1", "0"])
  })

  it("computes the common, natural and binary logarithms", () => {
    expect(computeWith(definition, { kind: "common", value: 100 }).primaryText).toBe("2")
    expect(computeWith(definition, { kind: "binary", value: 1024 }).primaryText).toBe("10")
    expect(computeWith(definition, { kind: "natural", value: Math.E }).primaryText).toBe("1")
    expect(computeWith(definition, { kind: "natural", value: 1 }).primaryText).toBe("0")
    expect(computeWith(definition, { value: 1 }).primaryText).toBe("0")
  })

  it("uses a custom base, including a base below one", () => {
    const baseThree = computeWith(definition, { kind: "custom", base: 3, value: 81 })
    expect(baseThree.primaryText).toBe("4")
    expect(metricOf(baseThree.blocks).caption).toBe("log_3(81)")

    const half = computeWith(definition, { kind: "custom", base: 0.5, value: 8 })
    expect(half.primaryText).toBe("-3")
    expect(statsOf(half.blocks).items[0]).toEqual({ label: "Base", value: "0.5" })
  })

  it("accepts the documented value and base caps", () => {
    expect(computeWith(definition, { value: 1e-12 }).primaryText).toBe("-12")
    expect(computeWith(definition, { value: 1e15 }).primaryText).toBe("15")
    expect(
      computeWith(definition, { kind: "custom", base: 1_000_000, value: 1e15 }).primaryText,
    ).toBe("2.5")
  })

  it("returns a notice for zero, a negative value, an out-of-range value or a bad base", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "logarithm-calculator",
      locale: "en-US",
    }
    const base = { kind: "common" as const, value: 1000, base: 2 }
    for (const input of [
      { ...base, value: 0 },
      { ...base, value: -1 },
      { ...base, value: 1e-13 },
      { ...base, value: 1e16 },
      { ...base, value: Number.NaN },
      { ...base, kind: "custom" as const, base: 1 },
      { ...base, kind: "custom" as const, base: 0 },
      { ...base, kind: "custom" as const, base: -2 },
      { ...base, kind: "custom" as const, base: 0.00001 },
      { ...base, value: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the logarithm.",
      })
    }
  })

  it("ships the logarithm preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "logarithm-calculator",
      name: "Logarithm Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "number", default: 1000 })
    expect(meta.fields.base).toMatchObject({ type: "number", default: 2 })
  })
})
