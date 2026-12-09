import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { summarize, summarizeWeighted } from "./average.ts"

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

describe("average-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const simple = results[0]
    const weighted = results[1]
    if (simple === undefined || weighted === undefined)
      throw new Error("a preset produced no result")

    expect(metricOf(simple.blocks)).toMatchObject({
      label: "Average",
      value: "25",
      caption: "4 values · sum 100",
    })
    expect(simple.primaryText).toBe("25")
    expect(metricOf(weighted.blocks)).toMatchObject({
      label: "Weighted average",
      value: "90",
      caption: "3 rows · total weight 5",
    })
    expect(weighted.primaryText).toBe("90")
  })

  it("computes the mean, median and modes of known lists", () => {
    expect(summarize([1, 2, 3, 4])).toMatchObject({
      count: 4,
      sum: 10,
      mean: 2.5,
      median: 2.5,
      modes: [],
    })
    expect(summarize([1, 2, 100])).toMatchObject({ mean: 103 / 3, median: 2 })
    expect(summarize([1, 1, 2, 3, 3])).toMatchObject({ modes: [1, 3] })
    expect(summarize([-10, 0, 10])).toMatchObject({ mean: 0, median: 0, min: -10, max: 10 })
  })

  it("computes a weighted mean and each weight's share", () => {
    const summary = summarizeWeighted([
      { value: 80, weight: 1 },
      { value: 90, weight: 3 },
      { value: 100, weight: 1 },
    ])
    expect(summary.mean).toBe(90)
    expect(summary.totalWeight).toBe(5)
    expect(summary.rows.map((row) => row.share)).toEqual([0.2, 0.6, 0.2])

    const zeroWeight = summarizeWeighted([
      { value: 10, weight: 0 },
      { value: 30, weight: 2 },
    ])
    expect(zeroWeight.mean).toBe(30)
  })

  it("renders the chosen mode and its table", () => {
    const simple = computeWith(definition, {
      mode: "simple",
      values: [{ value: 1 }, { value: 2 }, { value: 100 }],
    })
    expect(statsOf(simple.blocks).items).toContainEqual({ label: "Median", value: "2" })
    expect(statsOf(simple.blocks).items).toContainEqual({
      label: "Mode",
      value: "No repeated value",
    })
    expect(tableOf(simple.blocks).rows).toEqual([
      ["1", "-33.3333"],
      ["2", "-32.3333"],
      ["100", "+65.6667"],
    ])

    const weighted = computeWith(definition, {
      mode: "weighted",
      weighted: [
        { value: 2, weight: 1 },
        { value: 4, weight: 3 },
      ],
    })
    expect(metricOf(weighted.blocks).value).toBe("3.5")
    expect(tableOf(weighted.blocks).rows).toEqual([
      ["2", "1", "25%"],
      ["4", "3", "75%"],
    ])
  })

  it("returns a notice for empty, non-finite, overflowing or badly weighted input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "average-calculator",
      locale: "en-US",
    }
    for (const values of [
      [],
      [{ value: Number.NaN }],
      [{ value: Number.POSITIVE_INFINITY }],
      [{ value: 1e308 }, { value: 1e308 }],
    ]) {
      const result = definition.compute(
        { mode: "simple", values, weighted: [{ value: 1, weight: 1 }] },
        context,
      )
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the values.",
      })
    }

    const noWeight = computeWith(definition, {
      mode: "weighted",
      weighted: [{ value: 10, weight: 0 }],
    })
    expect(noWeight.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "At least one weight must be greater than zero.",
    })
    const negativeWeight = definition.compute(
      {
        mode: "weighted",
        values: [{ value: 1 }],
        weighted: [{ value: 10, weight: -1 }],
      },
      context,
    )
    expect(negativeWeight.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Weights cannot be negative.",
    })
  })

  it("ships both inventory presets with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    expect(
      meta.presets.map((preset) => ({
        slug: preset.slug,
        name: preset.name,
        category: preset.category,
      })),
    ).toEqual([
      {
        slug: "average-calculator",
        name: "Average Calculator",
        category: "utilities",
      },
      {
        slug: "weighted-average",
        name: "Weighted Average",
        category: "utilities",
      },
    ])
    expect(meta.presets[1]).toMatchObject({ locked: { mode: "weighted" } })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
    expect(meta.output).toBe("text")
    expect(meta.fields.values).toMatchObject({ type: "list", min: 1 })
    expect(meta.fields.weighted).toMatchObject({ type: "list", min: 1 })
  })
})
