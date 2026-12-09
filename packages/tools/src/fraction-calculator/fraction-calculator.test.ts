import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { decimalText, fractionText, mixedText, parseRational } from "./fraction.ts"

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

describe("fraction-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("5/4")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Result",
      value: "5/4",
      caption: "1/2 + 3/4",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Mixed number", value: "1 1/4" },
      { label: "Decimal preview", value: "1.25" },
      { label: "Numerator", value: "5" },
      { label: "Denominator", value: "4" },
      { label: "Exact", value: "Rational arithmetic" },
    ])
    expect(tableOf(result.blocks).rows).toContainEqual(["Percent preview", "125%"])
  })

  it("keeps exact rational arithmetic for decimals", () => {
    const result = computeWith(definition, { a: "0.1", b: "0.2" })
    expect(result.primaryText).toBe("3/10")
    expect(statsOf(result.blocks).items[1]).toEqual({
      label: "Decimal preview",
      value: "0.3",
    })
    expect(computeWith(definition, { a: "0.75", b: "0.25" }).primaryText).toBe("1")
  })

  it("adds, subtracts, multiplies and divides known fractions", () => {
    expect(computeWith(definition, { operation: "add", a: "2/3", b: "1/6" }).primaryText).toBe(
      "5/6",
    )
    expect(computeWith(definition, { operation: "subtract", a: "1/2", b: "3/4" }).primaryText).toBe(
      "-1/4",
    )
    expect(computeWith(definition, { operation: "multiply", a: "2/3", b: "3/4" }).primaryText).toBe(
      "1/2",
    )
    expect(computeWith(definition, { operation: "divide", a: "1/2", b: "3/4" }).primaryText).toBe(
      "2/3",
    )
    expect(computeWith(definition, { operation: "add", a: "1 1/2", b: "2 1/3" }).primaryText).toBe(
      "23/6",
    )
    expect(computeWith(definition, { operation: "multiply", a: "4", b: "3" }).primaryText).toBe(
      "12",
    )
  })

  it("handles negative values, zero and exact decimal spellings", () => {
    expect(computeWith(definition, { operation: "add", a: "-3/4", b: "1/4" }).primaryText).toBe(
      "-1/2",
    )
    expect(computeWith(definition, { operation: "add", a: "0", b: "0" }).primaryText).toBe("0")
    expect(parseRational("1.5e-3")).toEqual({ num: 3n, den: 2000n })
    expect(parseRational(".5")).toEqual({ num: 1n, den: 2n })
    expect(parseRational("-3/4")).toEqual({ num: -3n, den: 4n })

    const third = parseRational("1/3")
    expect(fractionText(third)).toBe("1/3")
    expect(mixedText(third)).toBe("1/3")
    expect(decimalText(third)).toBe("0.333333333333")
  })

  it("returns a notice for division by zero, a zero denominator or bad syntax", () => {
    for (const [a, b, operation] of [
      ["1/2", "0", "divide"],
      ["1/0", "1/2", "add"],
      ["abc", "1/2", "add"],
      ["1/-2", "1/2", "add"],
      ["1/2/3", "1/2", "add"],
      ["10000000000000", "1", "add"],
      ["1e99", "1", "add"],
    ] as const) {
      const result = computeWith(definition, { operation, a, b })
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the fraction.",
      })
    }
  })

  it("ships the fraction preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "fraction-calculator",
      name: "Fraction Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.a).toMatchObject({ type: "text", default: "1/2" })
    expect(meta.fields.b).toMatchObject({ type: "text", default: "3/4" })
  })
})
