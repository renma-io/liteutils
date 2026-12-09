import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, StatsBlock } from "@liteutils/toolkit"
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

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

describe("factorial-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "10!",
      value: "3,628,800",
      caption: "7 digits · 2 trailing zeros",
    })
    expect(result.primaryText).toBe("3628800")
    expect(codeOf(result.blocks).code).toBe("3628800")
  })

  it("computes small factorials exactly, including zero", () => {
    expect(computeWith(definition, { n: 0 }).primaryText).toBe("1")
    expect(computeWith(definition, { n: 1 }).primaryText).toBe("1")
    expect(computeWith(definition, { n: 5 }).primaryText).toBe("120")
    expect(computeWith(definition, { n: 7 }).primaryText).toBe("5040")
    expect(computeWith(definition, { n: 20 }).primaryText).toBe("2432902008176640000")
  })

  it("reports digits and trailing zeros for larger factorials", () => {
    const hundred = computeWith(definition, { n: 100 })
    expect(hundred.primaryText).toHaveLength(158)
    expect(statsOf(hundred.blocks).items).toContainEqual({ label: "Digits", value: "158" })
    expect(statsOf(hundred.blocks).items).toContainEqual({
      label: "Trailing zeros",
      value: "24",
    })
    expect(metricOf(hundred.blocks).value).toMatch(/^≈ 9\.332621544 × 10\^157$/u)

    const thousand = computeWith(definition, { n: 1000 })
    expect(thousand.primaryText).toHaveLength(2568)
    expect(statsOf(thousand.blocks).items).toContainEqual({ label: "Digits", value: "2,568" })
    expect(statsOf(thousand.blocks).items).toContainEqual({
      label: "Trailing zeros",
      value: "249",
    })
  })

  it("returns a notice above the cap, for a fraction or for a non-finite input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "factorial-calculator",
      locale: "en-US",
    }
    for (const n of [-1, 2.5, 1001, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = definition.compute({ n }, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check n.",
      })
    }
    expect(definition.compute({ n: 1001 }, context).blocks[0]).toMatchObject({
      body: "This page stops at 1,000 to keep the exact result manageable.",
    })
  })

  it("ships the factorial preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "factorial-calculator",
      name: "Factorial Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.n).toMatchObject({ type: "number", default: 10, min: 0, max: 1000 })
  })
})
