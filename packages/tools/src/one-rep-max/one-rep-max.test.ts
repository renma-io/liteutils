import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "one-rep-max",
  locale: "en-US",
} as const

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tablesOf = (blocks: ReadonlyArray<{ readonly kind: string }>): ReadonlyArray<TableBlock> =>
  blocks.filter((block): block is TableBlock => block.kind === "table")

describe("one-rep-max", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Estimated 1RM: 115.5 kg")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Estimated 1RM",
      value: "115.5 kg",
      caption: "100 kg × 5 reps · average of three formulas",
    })
    const tables = tablesOf(result.blocks)
    expect(tables).toHaveLength(2)
    expect(tables[0]?.rows).toEqual([
      ["Epley", "116.7 kg"],
      ["Brzycki", "112.5 kg"],
      ["Lombardi", "117.5 kg"],
      ["Average", "115.5 kg"],
    ])
    expect(tables[1]).toMatchObject({
      title: "Training loads",
      rows: [
        ["95%", "109.8 kg"],
        ["90%", "104.0 kg"],
        ["85%", "98.2 kg"],
        ["80%", "92.4 kg"],
        ["75%", "86.7 kg"],
        ["70%", "80.9 kg"],
      ],
    })
  })

  it("handles a lighter set of eight reps", () => {
    const result = computeWith(definition, { weight: 80, reps: 8 })
    expect(result.primaryText).toBe("Estimated 1RM: 99.7 kg")
    expect(metricOf(result.blocks).caption).toBe("80 kg × 8 reps · average of three formulas")
    expect(tablesOf(result.blocks)[1]?.rows[0]).toEqual(["95%", "94.7 kg"])
  })

  it("uses the single-rep formulas without a divide-by-zero", () => {
    const result = computeWith(definition, { weight: 120, reps: 1 })
    expect(result.primaryText).toBe("Estimated 1RM: 121.3 kg")
    expect(tablesOf(result.blocks)[0]?.rows).toEqual([
      ["Epley", "124.0 kg"],
      ["Brzycki", "120.0 kg"],
      ["Lombardi", "120.0 kg"],
      ["Average", "121.3 kg"],
    ])
  })

  it("returns a notice for zero weight and impossible reps", () => {
    const noWeight = definition.compute({ weight: 0, reps: 5 }, context)
    expect(noWeight.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the weight.",
      body: "Weight must be greater than zero.",
    })

    const noReps = definition.compute({ weight: 100, reps: 0 }, context)
    expect(noReps.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the reps.",
      body: "Reps must be a whole number between 1 and 30.",
    })

    const tooMany = definition.compute({ weight: 100, reps: 31 }, context)
    expect(tooMany.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the reps.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("one-rep-max has no legacyOptions")

    expect(legacyOptions({}, "one-rep-max")).toEqual({ weight: 100, reps: 5 })
    expect(legacyOptions({ weight: "80", reps: "8" }, "one-rep-max")).toEqual({
      weight: 80,
      reps: 8,
    })
    expect(legacyOptions({ weight: "heavy", reps: "many" }, "one-rep-max")).toEqual({
      weight: 100,
      reps: 5,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "one-rep-max",
      name: "One Rep Max Calculator",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.weight).toMatchObject({ type: "number", default: 100, min: 0.1, max: 1000 })
    expect(meta.fields.reps).toMatchObject({ type: "number", default: 5, min: 1, max: 30 })
  })
})
