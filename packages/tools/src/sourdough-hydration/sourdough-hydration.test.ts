import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "sourdough-hydration",
  locale: "en-US",
} as const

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

describe("sourdough-hydration", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Total hydration: 77.27%")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Total hydration",
      value: "77.27%",
      caption: "500 g flour + 100 g starter at 100% hydration",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "550 g (500 g + 50 g in starter)"],
      ["Water", "425 g (375 g added + 50 g in starter)"],
      ["Starter", "100 g"],
      ["Salt", "11 g"],
      ["Dough weight", "986 g"],
    ])
  })

  it("handles a 50% starter hydration and 80% target", () => {
    const result = computeWith(definition, {
      flour: 700,
      hydration: 80,
      starter: 150,
      starterHydration: 50,
      salt: 1.8,
    })
    expect(result.primaryText).toBe("Total hydration: 76.25%")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "800 g (700 g + 100 g in starter)"],
      ["Water", "610 g (560 g added + 50 g in starter)"],
      ["Starter", "150 g"],
      ["Salt", "14.4 g"],
      ["Dough weight", "1424.4 g"],
    ])
  })

  it("clamps a zero or negative flour weight and starter amount", () => {
    const result = definition.compute(
      { flour: -500, hydration: 75, starter: -20, starterHydration: 100, salt: 2 },
      context,
    )
    expect(result.primaryText).toBe("Total hydration: 75%")
    expect(metricOf(result.blocks).value).toBe("75%")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "1 g (1 g + 0 g in starter)"],
      ["Water", "0.8 g (0.8 g added + 0 g in starter)"],
      ["Starter", "0 g"],
      ["Salt", "0 g"],
      ["Dough weight", "1.8 g"],
    ])
  })

  it("keeps the legacy maths when there is no starter", () => {
    const result = computeWith(definition, { starter: 0, hydration: 70, salt: 0 })
    expect(result.primaryText).toBe("Total hydration: 70%")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Flour", "500 g (500 g + 0 g in starter)"],
      ["Water", "350 g (350 g added + 0 g in starter)"],
      ["Starter", "0 g"],
      ["Salt", "0 g"],
      ["Dough weight", "850 g"],
    ])
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("sourdough-hydration has no legacyOptions")

    expect(legacyOptions({}, "sourdough-hydration")).toEqual({
      flour: 500,
      hydration: 75,
      starter: 100,
      starterHydration: 100,
      salt: 2,
    })
    expect(
      legacyOptions(
        {
          flour: "700",
          hydration: "80",
          starter: "150",
          starterHydration: "50",
          salt: "1.8",
        },
        "sourdough-hydration",
      ),
    ).toEqual({ flour: 700, hydration: 80, starter: 150, starterHydration: 50, salt: 1.8 })
    expect(
      legacyOptions(
        {
          flour: "some",
          hydration: "wet",
          starter: "old",
          starterHydration: "runny",
          salt: "pinch",
        },
        "sourdough-hydration",
      ),
    ).toEqual({ flour: 500, hydration: 75, starter: 100, starterHydration: 100, salt: 2 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "sourdough-hydration",
      name: "Sourdough Hydration Calculator",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.flour).toMatchObject({ type: "number", default: 500, min: 1 })
    expect(meta.fields.starterHydration).toMatchObject({
      type: "number",
      default: 100,
      min: 1,
      max: 200,
    })
  })
})
