import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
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

describe("scientific-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("14")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Result",
      value: "14",
      caption: "Degrees · 6 decimal places",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Angle mode",
      value: "Degrees",
    })
  })

  it("evaluates known expressions with the shared parser", () => {
    expect(computeWith(definition, { expression: "2^3^2" }).primaryText).toBe("512")
    expect(computeWith(definition, { expression: "sqrt(144) + log(1000)" }).primaryText).toBe("15")
    expect(computeWith(definition, { expression: "5!" }).primaryText).toBe("120")
    expect(computeWith(definition, { expression: "gcd(12, 18)" }).primaryText).toBe("6")
    expect(computeWith(definition, { expression: "ncr(5, 2)" }).primaryText).toBe("10")
  })

  it("uses the chosen angle mode", () => {
    expect(computeWith(definition, { expression: "sin(90)" }).primaryText).toBe("1")
    expect(computeWith(definition, { expression: "sin(pi / 2)", angle: "rad" }).primaryText).toBe(
      "1",
    )
    expect(computeWith(definition, { expression: "asin(1)" }).primaryText).toBe("90")
  })

  it("respects decimal places and switches to scientific notation", () => {
    expect(computeWith(definition, { expression: "1 / 3", precision: 4 }).primaryText).toBe(
      "0.3333",
    )
    expect(computeWith(definition, { expression: "1 / 3", precision: 0 }).primaryText).toBe("0")
    expect(computeWith(definition, { expression: "10^20", precision: 6 }).primaryText).toBe(
      "1.000000e+20",
    )
    expect(computeWith(definition, { expression: "-0" }).primaryText).toBe("0")
  })

  it("returns a notice for a bad expression instead of throwing", () => {
    for (const expression of ["", "1 / 0", "foo", "2(3)", "sin()", "sqrt(-1)", "(".repeat(501)]) {
      const result = computeWith(definition, { expression })
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the expression.",
      })
    }
  })

  it("ships the scientific preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "scientific-calculator",
      name: "Scientific Calculator",
      category: "utilities",
      alsoIn: ["business"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.expression).toMatchObject({ type: "text", default: "2 + 3 * 4" })
    expect(meta.fields.angle).toMatchObject({ type: "choice", default: "deg" })
    expect(meta.fields.precision).toMatchObject({ type: "number", default: 6, max: 12 })
  })
})
