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

describe("pizza-dough", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("4 balls × 250 g = 1000 g dough")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Dough",
      value: "1000 g",
      caption: "4 balls × 250 g each",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "595.2 g"],
      ["Water", "386.9 g"],
      ["Salt", "14.9 g"],
      ["Instant yeast", "3 g"],
    ])
  })

  it("scales a larger batch at 70% hydration", () => {
    const result = computeWith(definition, {
      balls: 6,
      ballWeight: 280,
      hydration: 70,
      salt: 2,
      yeast: 0.3,
    })
    expect(result.primaryText).toBe("6 balls × 280 g = 1680 g dough")
    expect(metricOf(result.blocks).value).toBe("1680 g")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "975 g"],
      ["Water", "682.5 g"],
      ["Salt", "19.5 g"],
      ["Instant yeast", "2.9 g"],
    ])
  })

  it("clamps zero or negative ball counts and weights to the legacy minimums", () => {
    const result = definition.compute(
      { balls: 0, ballWeight: -10, hydration: 65, salt: 2.5, yeast: 0.5 },
      { now: new Date(2026, 11, 6), random: () => 0.5, presetSlug: "pizza-dough", locale: "en-US" },
    )
    expect(result.primaryText).toBe("1 balls × 50 g = 50 g dough")
    expect(metricOf(result.blocks).value).toBe("50 g")
    expect(tableOf(result.blocks).rows[0]).toEqual(["Flour", "29.8 g"])
  })

  it("keeps the legacy formula when salt or yeast is zero", () => {
    const result = computeWith(definition, { salt: 0, yeast: 0, hydration: 60 })
    expect(result.primaryText).toBe("4 balls × 250 g = 1000 g dough")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "625 g"],
      ["Water", "375 g"],
      ["Salt", "0 g"],
      ["Instant yeast", "0 g"],
    ])
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("pizza-dough has no legacyOptions")

    expect(legacyOptions({}, "pizza-dough")).toEqual({
      balls: 4,
      ballWeight: 250,
      hydration: 65,
      salt: 2.5,
      yeast: 0.5,
    })
    expect(
      legacyOptions(
        { balls: "6", ballWeight: "280", hydration: "70", salt: "2", yeast: "0.3" },
        "pizza-dough",
      ),
    ).toEqual({ balls: 6, ballWeight: 280, hydration: 70, salt: 2, yeast: 0.3 })
    expect(
      legacyOptions(
        { balls: "many", ballWeight: "heavy", hydration: "wet", salt: "salty", yeast: "lots" },
        "pizza-dough",
      ),
    ).toEqual({ balls: 4, ballWeight: 250, hydration: 65, salt: 2.5, yeast: 0.5 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "pizza-dough",
      name: "Pizza Dough Calculator",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.balls).toMatchObject({ type: "number", default: 4, min: 1 })
    expect(meta.fields.ballWeight).toMatchObject({ type: "number", default: 250, min: 50 })
  })
})
