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

describe("break-even-calculator", () => {
  it("finds the break-even units and revenue from the defaults", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Break-even units",
      value: "334",
      caption: "$16,666.67 revenue · 60% contribution margin",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Contribution per unit", value: "$30.00" },
      { label: "Contribution margin", value: "60%" },
      { label: "Break-even revenue", value: "$16,666.67" },
      { label: "Exact units", value: "333.33" },
      { label: "Fixed costs", value: "$10,000.00" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["167", "$8,350.00", "$13,340.00", "-$4,990.00"],
      ["334", "$16,700.00", "$16,680.00", "$20.00"],
      ["668", "$33,400.00", "$23,360.00", "$10,040.00"],
      ["1,002", "$50,100.00", "$30,040.00", "$20,060.00"],
    ])
    expect(result.primaryText).toBe("334 units to break even · $16,666.67 revenue")
    expect(noticeOf(result.blocks).tone).toBe("info")
  })

  it("solves a second exact break-even and a zero-fixed-cost case", () => {
    const exact = computeWith(definition, { fixedCosts: 6000, variableCost: 5, price: 15 })
    expect(metricOf(exact.blocks).value).toBe("600")
    expect(exact.primaryText).toBe("600 units to break even · $9,000.00 revenue")
    expect(statsOf(exact.blocks).items).toContainEqual({ label: "Exact units", value: "600" })
    expect(statsOf(exact.blocks).items).toContainEqual({
      label: "Contribution margin",
      value: "66.6667%",
    })

    const zero = computeWith(definition, { fixedCosts: 0, variableCost: 20, price: 50 })
    expect(metricOf(zero.blocks).value).toBe("0")
    expect(zero.primaryText).toBe("0 units to break even · $0.00 revenue")
    expect(tableOf(zero.blocks).rows).toEqual([
      ["0", "$0.00", "$0.00", "$0.00"],
      ["100", "$5,000.00", "$2,000.00", "$3,000.00"],
      ["500", "$25,000.00", "$10,000.00", "$15,000.00"],
      ["1,000", "$50,000.00", "$20,000.00", "$30,000.00"],
    ])
  })

  it("formats the currency and keeps a loss visible in the table", () => {
    const result = computeWith(definition, {
      fixedCosts: 1000,
      variableCost: 10,
      price: 20,
      currency: "EUR",
    })
    expect(metricOf(result.blocks).value).toBe("100")
    expect(metricOf(result.blocks).caption).toBe("€2,000.00 revenue · 50% contribution margin")
    expect(statsOf(result.blocks).items[0]).toEqual({
      label: "Contribution per unit",
      value: "€10.00",
    })
    expect(tableOf(result.blocks).rows[0]).toEqual(["50", "€1,000.00", "€1,500.00", "-€500.00"])
  })

  it("returns a notice for zero price, no contribution and impossible sizes", () => {
    const context = {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "break-even-calculator",
      locale: "en-US",
    }
    const base = { fixedCosts: 10000, variableCost: 20, price: 50, currency: "USD" as const }
    const cases: ReadonlyArray<readonly [typeof base, string]> = [
      [{ ...base, price: 0 }, "Price must be above zero."],
      [{ ...base, price: 20 }, "Price must be above variable cost."],
      [{ ...base, price: 10 }, "Price must be above variable cost."],
      [{ ...base, fixedCosts: -1 }, "Fixed costs must be zero or more."],
      [{ ...base, variableCost: Number.NaN }, "Variable cost must be zero or more."],
      [{ ...base, price: Number.POSITIVE_INFINITY }, "Price must be zero or more."],
      [
        { ...base, fixedCosts: 1_000_000_000_000, variableCost: 0, price: 0.000001 },
        "Those figures are too large to calculate.",
      ],
    ]
    for (const [input, message] of cases) {
      const result = definition.compute(input, context)
      expect(result.blocks[0], message).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the break-even inputs.",
        body: message,
      })
    }
  })

  it("declares its fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual(["fixedCosts", "variableCost", "price", "currency"])
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "break-even-calculator",
      name: "Break-even Calculator",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(preset.copy.faq.some((entry) => /tax|accounting|planning/iu.test(entry.a))).toBe(true)
    expect(meta.fields.fixedCosts).toMatchObject({ type: "number", default: 10000, min: 0 })
    expect(meta.fields.price).toMatchObject({ type: "number", default: 50, min: 0 })
  })
})
