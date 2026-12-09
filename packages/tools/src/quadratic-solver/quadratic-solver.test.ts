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

describe("quadratic-solver", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("2, 3")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Roots",
      value: "2, 3",
      caption: "x² − 5x + 6 = 0",
    })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Discriminant", value: "1" })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Vertex",
      value: "(2.5, -0.25)",
    })
    expect(tableOf(result.blocks).rows).toHaveLength(7)
  })

  it("solves known quadratic equations", () => {
    expect(computeWith(definition, { a: 2, b: 3, c: -2 }).primaryText).toBe("-2, 0.5")
    expect(computeWith(definition, { a: 1, b: -2, c: 1 }).primaryText).toBe("1")
    expect(computeWith(definition, { a: 1, b: 0, c: -9 }).primaryText).toBe("-3, 3")
    expect(statsOf(computeWith(definition, { a: 1, b: -2, c: 1 }).blocks).items).toContainEqual({
      label: "Nature",
      value: "One repeated real root",
    })
  })

  it("returns complex roots when the discriminant is negative", () => {
    const result = computeWith(definition, { a: 1, b: 0, c: 1 })
    expect(result.primaryText).toBe("0 ± 1i")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Complex roots",
      value: "0 ± 1i",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Nature",
      value: "Two complex roots",
    })
    expect(result.blocks.at(-1)).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "The parabola never crosses zero.",
    })
  })

  it("solves a linear equation, an identity and an impossible equation", () => {
    const linear = computeWith(definition, { a: 0, b: 2, c: -4 })
    expect(linear.primaryText).toBe("2")
    expect(metricOf(linear.blocks).label).toBe("Root")

    const identity = computeWith(definition, { a: 0, b: 0, c: 0 })
    expect(identity.primaryText).toBe("every x")
    expect(metricOf(identity.blocks).label).toBe("Every x")

    const impossible = computeWith(definition, { a: 0, b: 0, c: 5 })
    expect(impossible.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No solution.",
    })
  })

  it("returns a notice for non-finite or oversized coefficients", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "quadratic-solver",
      locale: "en-US",
    }
    for (const input of [
      { a: Number.NaN, b: 0, c: 1 },
      { a: 1, b: Number.POSITIVE_INFINITY, c: 1 },
      { a: 1_000_001, b: 0, c: 1 },
      { a: 1, b: -1_000_001, c: 1 },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the coefficients.",
      })
    }
  })

  it("ships the quadratic preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "quadratic-solver",
      name: "Quadratic Equation Solver",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.a).toMatchObject({ type: "number", default: 1 })
    expect(meta.fields.b).toMatchObject({ type: "number", default: -5 })
    expect(meta.fields.c).toMatchObject({ type: "number", default: 6 })
  })
})
