import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("serving-planner", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Plan for 14 servings (12 guests + 10% buffer)")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Servings",
      value: "14",
      caption: "12 guests + 10% buffer",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Protein", "2.52 kg"],
      ["Starch", "2.1 kg"],
      ["Vegetables", "2.8 kg"],
      ["Side 1", "2.1 kg"],
      ["Side 2", "2.1 kg"],
      ["Sauce", "840 ml"],
      ["Bread", "0.84 kg"],
    ])
  })

  it("plans a larger party with three sides", () => {
    const result = computeWith(definition, { guests: 20, sides: 3, buffer: 15 })
    expect(result.primaryText).toBe("Plan for 23 servings (20 guests + 15% buffer)")
    expect(metricOf(result.blocks).value).toBe("23")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Protein", "4.14 kg"],
      ["Starch", "3.45 kg"],
      ["Vegetables", "4.6 kg"],
      ["Side 1", "3.45 kg"],
      ["Side 2", "3.45 kg"],
      ["Side 3", "3.45 kg"],
      ["Sauce", "1380 ml"],
      ["Bread", "1.38 kg"],
    ])
  })

  it("keeps at least one guest and drops negative sides", () => {
    const result = definition.compute(
      { guests: 0, sides: -2, buffer: 0 },
      {
        now: new Date(2026, 11, 6),
        random: () => 0.5,
        presetSlug: "serving-planner",
        locale: "en-US",
      },
    )
    expect(result.primaryText).toBe("Plan for 1 servings (1 guests + 0% buffer)")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Protein", "0.18 kg"],
      ["Starch", "0.15 kg"],
      ["Vegetables", "0.2 kg"],
      ["Sauce", "60 ml"],
      ["Bread", "0.06 kg"],
    ])
  })

  it("allows a zero buffer and no sides", () => {
    const result = computeWith(definition, { guests: 8, sides: 0, buffer: 0 })
    expect(result.primaryText).toBe("Plan for 8 servings (8 guests + 0% buffer)")
    expect(tableOf(result.blocks).rows).toHaveLength(5)
    expect(tableOf(result.blocks).rows.at(-2)).toEqual(["Sauce", "480 ml"])
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("serving-planner has no legacyOptions")

    expect(legacyOptions({}, "serving-planner")).toEqual({ guests: 12, sides: 2, buffer: 10 })
    expect(legacyOptions({ guests: "20", sides: "3", buffer: "15" }, "serving-planner")).toEqual({
      guests: 20,
      sides: 3,
      buffer: 15,
    })
    expect(
      legacyOptions({ guests: "many", sides: "few", buffer: "lots" }, "serving-planner"),
    ).toEqual({ guests: 12, sides: 2, buffer: 10 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "serving-planner",
      name: "Serving Planner",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.guests).toMatchObject({ type: "number", default: 12, min: 1 })
    expect(meta.fields.sides).toMatchObject({ type: "number", default: 2, min: 0 })
    expect(meta.fields.buffer).toMatchObject({ type: "number", default: 10, min: 0, max: 50 })
  })
})
