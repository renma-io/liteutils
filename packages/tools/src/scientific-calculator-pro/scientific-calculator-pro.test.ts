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

describe("scientific-calculator-pro", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("14")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "First result",
      value: "14",
      caption: "3 expressions · degrees",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "2 + 3 * 4", "14"],
      ["2", "sqrt(144)", "12"],
      ["3", "x^2 + y", "13"],
    ])
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Variables",
      value: "x = 3, y = 4",
    })
  })

  it("evaluates several lines with named variables", () => {
    const result = computeWith(definition, {
      expressions: "x + y + z\nx * y * z\nhypot(x, y)",
      variables: "x = 5, y = 2, z = 1",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "x + y + z", "8"],
      ["2", "x * y * z", "10"],
      ["3", "hypot(x, y)", "5.38516481"],
    ])
    expect(result.primaryText).toBe("8")
  })

  it("accepts expressions and new lines in the variable box", () => {
    const result = computeWith(definition, {
      expressions: "x^2 + y",
      variables: "x = 2 + 3\ny = 4 * 2",
    })
    expect(result.primaryText).toBe("33")
  })

  it("uses the chosen angle mode and decimal places", () => {
    const result = computeWith(definition, {
      expressions: "sin(90)\ncos(0)\n1 / 4",
      variables: "",
      precision: 2,
    })
    expect(tableOf(result.blocks).rows.map((row) => row[2])).toEqual(["1", "1", "0.25"])

    const radians = computeWith(definition, {
      expressions: "sin(pi / 2)",
      variables: "",
      angle: "rad",
    })
    expect(radians.primaryText).toBe("1")
  })

  it("returns a notice with the failing line or variable", () => {
    for (const [expressions, variables, message] of [
      ["", "", /at least one expression/u],
      [Array.from({ length: 21 }, () => "1").join("\n"), "", /at most 20 expressions/u],
      ["1 + 1", "x = 1, x = 2", /assigned more than once/u],
      ["1 + 1", "w = 1", /not one of the allowed variables/u],
      ["1 + 1", "x = y", /Unknown name/u],
      ["1 + 1", "x 3", /not a variable assignment/u],
      ["1 + 1\n2 + 2\n1 / 0", "", /Line 3: Division by zero/u],
      ["(".repeat(501), "", /under 500 characters/u],
    ] as const) {
      const result = computeWith(definition, { expressions, variables })
      expect(result.blocks[0], message.source).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the expressions.",
        body: expect.stringMatching(message),
      })
    }
  })

  it("ships the Pro preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "scientific-calculator-pro",
      name: "Scientific Calculator Pro",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.expressions).toMatchObject({
      type: "text",
      default: "2 + 3 * 4\nsqrt(144)\nx^2 + y",
      multiline: true,
    })
    expect(meta.fields.variables).toMatchObject({ type: "text", default: "x = 3, y = 4" })
    expect(meta.fields.precision).toMatchObject({ type: "number", default: 8, max: 12 })
  })
})
