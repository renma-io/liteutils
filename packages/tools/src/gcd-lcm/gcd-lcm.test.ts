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

describe("gcd-lcm", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("6")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "GCD",
      value: "6",
      caption: "2 numbers · greatest common divisor",
    })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "LCM", value: "36" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Coprime", value: "No" })
    expect(tableOf(result.blocks).rows).toEqual([
      ["12", "12", "12"],
      ["18", "6", "36"],
    ])
  })

  it("computes known GCD and LCM values for several numbers", () => {
    const three = computeWith(definition, { numbers: "8, 12, 16" })
    expect(three.primaryText).toBe("4")
    expect(statsOf(three.blocks).items[0]).toEqual({ label: "LCM", value: "48" })
    expect(tableOf(three.blocks).rows.at(-1)).toEqual(["16", "4", "48"])

    const coprime = computeWith(definition, { numbers: "17 19" })
    expect(coprime.primaryText).toBe("1")
    expect(statsOf(coprime.blocks).items[0]).toEqual({ label: "LCM", value: "323" })
    expect(statsOf(coprime.blocks).items[2]).toEqual({ label: "Coprime", value: "Yes" })

    const single = computeWith(definition, { numbers: "42" })
    expect(single.primaryText).toBe("42")
    expect(statsOf(single.blocks).items[0]).toEqual({ label: "LCM", value: "42" })
  })

  it("handles negative numbers and a zero beside another number", () => {
    const negative = computeWith(definition, { numbers: "-12, 18" })
    expect(negative.primaryText).toBe("6")
    expect(statsOf(negative.blocks).items[0]).toEqual({ label: "LCM", value: "36" })

    const zero = computeWith(definition, { numbers: "0, 5" })
    expect(zero.primaryText).toBe("5")
    expect(statsOf(zero.blocks).items[0]).toEqual({ label: "LCM", value: "0" })
  })

  it("returns a notice for all zeros, decimals, junk, too many numbers or a huge value", () => {
    for (const numbers of [
      "0, 0",
      "1.5, 3",
      "12, abc",
      "",
      Array.from({ length: 13 }, () => "2").join(", "),
      "1000000000001",
      "1e5",
    ]) {
      const result = computeWith(definition, { numbers })
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the number list.",
      })
    }
    expect(computeWith(definition, { numbers: "0, 0" }).blocks[0]).toMatchObject({
      body: "At least one number must be non-zero.",
    })
    expect(computeWith(definition, { numbers: "x".repeat(501) }).blocks[0]).toMatchObject({
      body: "Keep the list under 500 characters.",
    })
  })

  it("ships the GCD and LCM preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "gcd-lcm",
      name: "GCD & LCM Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.numbers).toMatchObject({ type: "text", default: "12, 18" })
  })
})
