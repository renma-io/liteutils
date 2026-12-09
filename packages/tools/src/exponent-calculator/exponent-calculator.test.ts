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

describe("exponent-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Power",
      value: "1,024",
      caption: "2 ^ 10",
    })
    expect(result.primaryText).toBe("1,024")
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Scientific",
      value: "1.024000e+3",
    })
    expect(tableOf(result.blocks).rows[0]).toEqual(["1", "2"])
  })

  it("raises known powers, including negative bases and exponents", () => {
    expect(computeWith(definition, { base: 2, exponent: -3 }).primaryText).toBe("0.125")
    expect(computeWith(definition, { base: -2, exponent: 3 }).primaryText).toBe("-8")
    expect(computeWith(definition, { base: 0, exponent: 5 }).primaryText).toBe("0")
    expect(computeWith(definition, { base: 10, exponent: 3 }).primaryText).toBe("1,000")
    expect(computeWith(definition, { base: 9, exponent: 0.5 }).primaryText).toBe("3")
  })

  it("takes known roots, including an odd root of a negative radicand", () => {
    const square = computeWith(definition, { operation: "root", radicand: 16, degree: 2 })
    expect(metricOf(square.blocks)).toMatchObject({
      label: "Root",
      value: "4",
      caption: "2nd root of 16",
    })
    expect(statsOf(square.blocks).items).toContainEqual({ label: "Squared", value: "16" })
    expect(statsOf(square.blocks).items).toContainEqual({ label: "Reciprocal", value: "0.25" })

    const cube = computeWith(definition, { operation: "root", radicand: -8, degree: 3 })
    expect(cube.primaryText).toBe("-2")
    expect(tableOf(cube.blocks).rows).toEqual([
      ["2nd", "Not real"],
      ["3rd", "-2"],
      ["4th", "Not real"],
      ["5th", "-1.51571657"],
      ["6th", "Not real"],
    ])
    expect(
      computeWith(definition, { operation: "root", radicand: 27, degree: 3 }).primaryText,
    ).toBe("3")
  })

  it("returns a notice for domain errors, division by zero and overflow", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "exponent-calculator",
      locale: "en-US",
    }
    const base = {
      operation: "power" as const,
      base: 2,
      exponent: 3,
      radicand: 16,
      degree: 2,
    }
    for (const input of [
      { ...base, base: 0, exponent: 0 },
      { ...base, base: 0, exponent: -1 },
      { ...base, base: -8, exponent: 0.5 },
      { ...base, base: 10, exponent: 1000 },
      { ...base, base: Number.NaN },
      { ...base, operation: "root" as const, radicand: -16, degree: 2 },
      { ...base, operation: "root" as const, radicand: 16, degree: 2.5 },
      { ...base, operation: "root" as const, radicand: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the power or root.",
      })
    }
  })

  it("ships the exponent preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "exponent-calculator",
      name: "Exponent & Root Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.base).toMatchObject({ type: "number", default: 2 })
    expect(meta.fields.degree).toMatchObject({ type: "number", default: 2, min: 2 })
  })
})
