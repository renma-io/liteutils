import { describe, expect, it } from "vitest"
import type { MetricBlock, NoticeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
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

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block as NoticeBlock
}

describe("markup-calculator", () => {
  it("turns the default cost and markup into a price, profit and margin", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Selling price",
      value: "$90.00",
      caption: "50% markup on $60.00 cost",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Cost", value: "$60.00" },
      { label: "Profit", value: "$30.00" },
      { label: "Markup", value: "50%" },
      { label: "Margin", value: "33.3333%" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["10%", "$66.00", "$6.00", "9.0909%"],
      ["25%", "$75.00", "$15.00", "20%"],
      ["50%", "$90.00", "$30.00", "33.3333%"],
      ["100%", "$120.00", "$60.00", "50%"],
    ])
    expect(result.primaryText).toBe("$90.00 selling price · $30.00 profit · 33.3333% margin")
    expect(noticeOf(result.blocks).tone).toBe("info")
  })

  it("computes a doubling markup and a smaller round price", () => {
    const double = computeWith(definition, { cost: 100, markupPercent: 100 })
    expect(metricOf(double.blocks).value).toBe("$200.00")
    expect(statsOf(double.blocks).items).toEqual([
      { label: "Cost", value: "$100.00" },
      { label: "Profit", value: "$100.00" },
      { label: "Markup", value: "100%" },
      { label: "Margin", value: "50%" },
    ])

    const quarter = computeWith(definition, { cost: 80, markupPercent: 25 })
    expect(metricOf(quarter.blocks).value).toBe("$100.00")
    expect(quarter.primaryText).toBe("$100.00 selling price · $20.00 profit · 20% margin")
  })

  it("reports n/a margin at zero cost and keeps zero markup valid", () => {
    const free = computeWith(definition, { cost: 0, markupPercent: 50 })
    expect(metricOf(free.blocks).value).toBe("$0.00")
    expect(statsOf(free.blocks).items).toContainEqual({
      label: "Margin",
      value: "n/a (no cost)",
    })
    expect(free.primaryText).toBe("$0.00 selling price · $0.00 profit · margin n/a")
    expect(tableOf(free.blocks).rows[0]).toEqual(["10%", "$0.00", "$0.00", "n/a"])

    const flat = computeWith(definition, { cost: 60, markupPercent: 0 })
    expect(metricOf(flat.blocks).value).toBe("$60.00")
    expect(statsOf(flat.blocks).items).toContainEqual({ label: "Margin", value: "0%" })
  })

  it("formats another currency and rounds percentages to four places", () => {
    const result = computeWith(definition, { cost: 60, markupPercent: 50, currency: "EUR" })
    expect(metricOf(result.blocks).value).toBe("€90.00")
    expect(metricOf(result.blocks).caption).toBe("50% markup on €60.00 cost")
    expect(statsOf(result.blocks).items[3]).toEqual({ label: "Margin", value: "33.3333%" })
  })

  it("returns a notice for negative, oversized and non-finite inputs", () => {
    const context = {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "markup-calculator",
      locale: "en-US",
    }
    const base = { cost: 60, markupPercent: 50, currency: "USD" as const }
    const cases: ReadonlyArray<readonly [typeof base, string]> = [
      [{ ...base, cost: -1 }, "Cost must be zero or more."],
      [{ ...base, markupPercent: -1 }, "Markup must be zero or more."],
      [{ ...base, markupPercent: 100_001 }, "Markup must be 100,000% or less."],
      [{ ...base, cost: Number.NaN }, "Cost must be zero or more."],
      [{ ...base, markupPercent: Number.POSITIVE_INFINITY }, "Markup must be zero or more."],
    ]
    for (const [input, message] of cases) {
      const result = definition.compute(input, context)
      expect(result.blocks[0], message).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the cost and markup.",
        body: message,
      })
    }
  })

  it("declares its fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual(["cost", "markupPercent", "currency"])
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "markup-calculator",
      name: "Markup Calculator",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(preset.copy.faq.some((entry) => /markup.*margin|margin.*markup/iu.test(entry.a))).toBe(
      true,
    )
    expect(meta.fields.cost).toMatchObject({ type: "number", default: 60, min: 0 })
    expect(meta.fields.markupPercent).toMatchObject({ type: "number", default: 50, max: 100000 })
  })
})
