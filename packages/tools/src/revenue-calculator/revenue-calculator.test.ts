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

describe("revenue-calculator", () => {
  it("turns the default units and price into gross and net revenue", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Net revenue",
      value: "$10,000.00",
      caption: "250 units · $10,000.00 gross",
      tone: "neutral",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Gross revenue", value: "$10,000.00" },
      { label: "Refunds", value: "$0.00" },
      { label: "Net revenue", value: "$10,000.00" },
      { label: "Average per unit", value: "$40.00" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["100", "$4,000.00", "$4,000.00"],
      ["250", "$10,000.00", "$10,000.00"],
      ["500", "$20,000.00", "$20,000.00"],
      ["1,000", "$40,000.00", "$40,000.00"],
    ])
    expect(result.primaryText).toBe("$10,000.00 net revenue from 250 units")
    expect(noticeOf(result.blocks).tone).toBe("info")
  })

  it("subtracts a refund from gross revenue and the average", () => {
    const result = computeWith(definition, { unitsSold: 250, pricePerUnit: 40, refunds: 500 })
    expect(metricOf(result.blocks).value).toBe("$9,500.00")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Gross revenue", value: "$10,000.00" },
      { label: "Refunds", value: "$500.00" },
      { label: "Net revenue", value: "$9,500.00" },
      { label: "Average per unit", value: "$38.00" },
    ])
    expect(result.primaryText).toBe("$9,500.00 net revenue from 250 units")
  })

  it("allows refunds to exceed sales and reports the negative result", () => {
    const result = computeWith(definition, {
      unitsSold: 0,
      pricePerUnit: 40,
      refunds: 200,
    })
    expect(metricOf(result.blocks)).toMatchObject({ value: "-$200.00", tone: "bad" })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Average per unit",
      value: "n/a (no units)",
    })
    expect(tableOf(result.blocks).rows[0]).toEqual(["100", "$4,000.00", "$3,800.00"])
    expect(result.primaryText).toBe("-$200.00 net revenue from 0 units")
  })

  it("keeps zero revenue, another currency and a fractional price valid", () => {
    const zero = computeWith(definition, { unitsSold: 0, pricePerUnit: 40, refunds: 0 })
    expect(metricOf(zero.blocks).value).toBe("$0.00")
    expect(statsOf(zero.blocks).items).toContainEqual({
      label: "Average per unit",
      value: "n/a (no units)",
    })

    const euro = computeWith(definition, {
      unitsSold: 10,
      pricePerUnit: 12.5,
      refunds: 5,
      currency: "EUR",
    })
    expect(metricOf(euro.blocks).value).toBe("€120.00")
    expect(metricOf(euro.blocks).caption).toBe("10 units · €125.00 gross")
    expect(statsOf(euro.blocks).items).toContainEqual({
      label: "Average per unit",
      value: "€12.00",
    })
  })

  it("returns a notice for negative, fractional, oversized and non-finite inputs", () => {
    const context = {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "revenue-calculator",
      locale: "en-US",
    }
    const base = {
      unitsSold: 250,
      pricePerUnit: 40,
      refunds: 0,
      currency: "USD" as const,
    }
    const cases: ReadonlyArray<readonly [typeof base, string]> = [
      [{ ...base, unitsSold: -1 }, "Units sold must be zero or more."],
      [{ ...base, pricePerUnit: -1 }, "Price per unit must be zero or more."],
      [{ ...base, refunds: -1 }, "Refunds must be zero or more."],
      [{ ...base, unitsSold: 2.5 }, "Units sold must be a whole number."],
      [{ ...base, unitsSold: Number.NaN }, "Units sold must be zero or more."],
      [{ ...base, pricePerUnit: Number.POSITIVE_INFINITY }, "Price per unit must be zero or more."],
      [{ ...base, unitsSold: 1_000_000_001 }, "Units sold must be 1,000,000,000 or less."],
      [{ ...base, pricePerUnit: 1_000_000_001 }, "Price per unit must be 1,000,000,000 or less."],
      [{ ...base, refunds: 1_000_000_000_001 }, "Refunds must be 1,000,000,000,000 or less."],
    ]
    for (const [input, message] of cases) {
      const result = definition.compute(input, context)
      expect(result.blocks[0], message).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the revenue inputs.",
        body: message,
      })
    }
  })

  it("declares its fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual(["unitsSold", "pricePerUnit", "refunds", "currency"])
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "revenue-calculator",
      name: "Revenue Calculator",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(preset.copy.faq.some((entry) => /profit|cost/iu.test(entry.a))).toBe(true)
    expect(meta.fields.unitsSold).toMatchObject({ type: "number", default: 250, min: 0 })
    expect(meta.fields.pricePerUnit).toMatchObject({ type: "number", default: 40, min: 0 })
    expect(meta.fields.refunds).toMatchObject({ type: "number", default: 0, min: 0 })
  })
})
