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

describe("commission-calculator", () => {
  it("finds the gross commission and full agent share from the defaults", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(metricOf(result.blocks)).toMatchObject({
      label: "Commission",
      value: "$250.00",
      caption: "$5,000.00 sale · 5% rate",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Sale amount", value: "$5,000.00" },
      { label: "Commission rate", value: "5%" },
      { label: "Gross commission", value: "$250.00" },
      { label: "Agent share", value: "$250.00" },
      { label: "Brokerage share", value: "$0.00" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["$1,000.00", "$50.00", "$50.00"],
      ["$2,500.00", "$125.00", "$125.00"],
      ["$5,000.00", "$250.00", "$250.00"],
      ["$10,000.00", "$500.00", "$500.00"],
    ])
    expect(result.primaryText).toBe("$250.00 commission · $250.00 agent share")
    expect(noticeOf(result.blocks).tone).toBe("info")
  })

  it("splits the commission between agent and brokerage", () => {
    const result = computeWith(definition, { saleAmount: 5000, commissionRate: 5, agentSplit: 60 })
    expect(metricOf(result.blocks).value).toBe("$250.00")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Agent share", value: "$150.00" })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Brokerage share",
      value: "$100.00",
    })
    expect(result.primaryText).toBe("$250.00 commission · $150.00 agent share")
  })

  it("supports another currency and a fractional rate", () => {
    const result = computeWith(definition, {
      saleAmount: 12500,
      commissionRate: 3.5,
      agentSplit: 80,
      currency: "EUR",
    })
    expect(metricOf(result.blocks).value).toBe("€437.50")
    expect(metricOf(result.blocks).caption).toBe("€12,500.00 sale · 3.5% rate")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Sale amount", value: "€12,500.00" },
      { label: "Commission rate", value: "3.5%" },
      { label: "Gross commission", value: "€437.50" },
      { label: "Agent share", value: "€350.00" },
      { label: "Brokerage share", value: "€87.50" },
    ])
  })

  it("keeps zero sale, zero rate and both split extremes valid", () => {
    expect(
      computeWith(definition, { saleAmount: 0, commissionRate: 5, agentSplit: 50 }).primaryText,
    ).toBe("$0.00 commission · $0.00 agent share")
    expect(
      computeWith(definition, { saleAmount: 5000, commissionRate: 0, agentSplit: 50 }).primaryText,
    ).toBe("$0.00 commission · $0.00 agent share")
    expect(
      statsOf(
        computeWith(definition, { saleAmount: 5000, commissionRate: 5, agentSplit: 0 }).blocks,
      ).items,
    ).toContainEqual({ label: "Brokerage share", value: "$250.00" })
    expect(
      statsOf(
        computeWith(definition, { saleAmount: 5000, commissionRate: 100, agentSplit: 100 }).blocks,
      ).items,
    ).toContainEqual({ label: "Gross commission", value: "$5,000.00" })
  })

  it("returns a notice for negative and out-of-range values", () => {
    const context = {
      now: new Date(0),
      random: () => 0.5,
      presetSlug: "commission-calculator",
      locale: "en-US",
    }
    const base = { saleAmount: 5000, commissionRate: 5, agentSplit: 100, currency: "USD" as const }
    const cases: ReadonlyArray<readonly [typeof base, string]> = [
      [{ ...base, saleAmount: -1 }, "Sale amount must be zero or more."],
      [{ ...base, commissionRate: -1 }, "Commission rate must be zero or more."],
      [{ ...base, commissionRate: 101 }, "Commission rate must be 100% or less."],
      [{ ...base, agentSplit: -1 }, "Agent split must be zero or more."],
      [{ ...base, agentSplit: 101 }, "Agent split must be 100% or less."],
      [{ ...base, commissionRate: Number.NaN }, "Commission rate must be zero or more."],
      [{ ...base, saleAmount: Number.POSITIVE_INFINITY }, "Sale amount must be zero or more."],
    ]
    for (const [input, message] of cases) {
      const result = definition.compute(input, context)
      expect(result.blocks[0], message).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the commission inputs.",
        body: message,
      })
    }
  })

  it("declares its fields, plain name and original copy", () => {
    expect(Object.keys(meta.fields)).toEqual([
      "saleAmount",
      "commissionRate",
      "agentSplit",
      "currency",
    ])
    expect(meta.output).toBe("text")
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "commission-calculator",
      name: "Commission Calculator",
      category: "business",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(preset.copy.faq.some((entry) => /tax|payroll|advice/iu.test(entry.a))).toBe(true)
    expect(meta.fields.saleAmount).toMatchObject({ type: "number", default: 5000, min: 0 })
    expect(meta.fields.commissionRate).toMatchObject({ type: "number", default: 5, max: 100 })
  })
})
