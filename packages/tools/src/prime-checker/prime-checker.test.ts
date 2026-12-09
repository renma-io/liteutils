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

describe("prime-checker", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("prime")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Prime",
      value: "97",
      tone: "good",
    })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Smallest factor", value: "None" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Factorisation", value: "None" })
    expect(tableOf(result.blocks).rows[0]).toEqual(["2", "1", "No"])
  })

  it("recognises known primes", () => {
    for (const n of [2, 3, 5, 97, 7919, 999_983]) {
      expect(computeWith(definition, { n }).primaryText).toBe("prime")
    }
  })

  it("factors composite numbers", () => {
    const ninetyOne = computeWith(definition, { n: 91 })
    expect(ninetyOne.primaryText).toBe("not prime")
    expect(statsOf(ninetyOne.blocks).items).toContainEqual({
      label: "Smallest factor",
      value: "7",
    })
    expect(statsOf(ninetyOne.blocks).items).toContainEqual({
      label: "Factorisation",
      value: "7 × 13",
    })

    expect(statsOf(computeWith(definition, { n: 100 }).blocks).items).toContainEqual({
      label: "Factorisation",
      value: "2^2 × 5^2",
    })
    expect(statsOf(computeWith(definition, { n: 1_000_000_000_000 }).blocks).items).toContainEqual({
      label: "Factorisation",
      value: "2^12 × 5^12",
    })
  })

  it("reports zero, one and negative numbers as not prime", () => {
    for (const n of [0, 1, -7, -1]) {
      const result = computeWith(definition, { n })
      expect(result.primaryText).toBe("not prime")
      expect(metricOf(result.blocks).tone).toBe("neutral")
    }
  })

  it("returns a notice for a fraction, an oversized number or a non-finite value", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "prime-checker",
      locale: "en-US",
    }
    for (const n of [2.5, 1_000_000_000_001, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = definition.compute({ n }, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the number.",
      })
    }
    expect(definition.compute({ n: 1_000_000_000_001 }, context).blocks[0]).toMatchObject({
      body: "This page checks numbers up to 1,000,000,000,000 in size.",
    })
  })

  it("ships the prime preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "prime-checker",
      name: "Prime Number Checker",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.n).toMatchObject({
      type: "number",
      default: 97,
      min: -1_000_000_000_000,
      max: 1_000_000_000_000,
    })
  })
})
