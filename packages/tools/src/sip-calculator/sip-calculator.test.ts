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

describe("sip-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$1,161,695.38")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Maturity value",
      value: "$1,161,695.38",
      caption: "120 months · 12% a year",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Invested",
      value: "$600,000.00",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Returns",
      value: "$561,695.38",
    })
    expect(tableOf(result.blocks).rows).toHaveLength(11)
  })

  it("handles a zero return and a one-year plan", () => {
    const result = computeWith(definition, { monthly: 1000, rate: 0, years: 1 })
    expect(result.primaryText).toBe("$12,000.00")
    expect(tableOf(result.blocks).rows).toEqual([
      ["0", "$0.00", "$0.00", "$0.00"],
      ["1", "$12,000.00", "$12,000.00", "$0.00"],
    ])
    expect(statsOf(result.blocks).items[1]).toEqual({ label: "Returns", value: "$0.00" })
  })

  it("raises the monthly amount with an annual step-up", () => {
    const result = computeWith(definition, {
      monthly: 1000,
      rate: 0,
      years: 2,
      stepUp: 10,
    })
    expect(result.primaryText).toBe("$25,200.00")
    expect(statsOf(result.blocks).items[1]).toEqual({
      label: "Returns",
      value: "$0.00",
    })
    expect(statsOf(result.blocks).items[4]).toEqual({
      label: "Final monthly amount",
      value: "$1,100.00",
    })
    expect(tableOf(result.blocks).rows.at(-1)).toEqual(["2", "$25,200.00", "$25,200.00", "$0.00"])
  })

  it("accepts a starting amount with no monthly investment", () => {
    const result = computeWith(definition, { monthly: 0, initial: 10_000, rate: 0, years: 1 })
    expect(result.primaryText).toBe("$10,000.00")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Invested", value: "$10,000.00" })
  })

  it("handles a negative return and a zero-year plan", () => {
    const negative = computeWith(definition, { monthly: 1000, rate: -10, years: 1 })
    expect(negative.primaryText).toContain("$")
    expect(negative.primaryText).not.toContain("NaN")
    expect(negative.blocks[0]?.kind).toBe("metric")

    const zeroYears = computeWith(definition, { monthly: 0, initial: 5000, years: 0 })
    expect(zeroYears.primaryText).toBe("$5,000.00")
    expect(tableOf(zeroYears.blocks).rows).toHaveLength(1)
  })

  it("returns a notice for missing amounts, impossible rates or non-finite input", () => {
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "sip-calculator",
      locale: "en-US",
    }
    const base = {
      monthly: 5000,
      initial: 0,
      rate: 12,
      years: 10,
      stepUp: 0,
      currency: "USD" as const,
    }
    for (const input of [
      { ...base, monthly: 0, initial: 0 },
      { ...base, monthly: -1 },
      { ...base, initial: -1 },
      { ...base, rate: -100 },
      { ...base, rate: 101 },
      { ...base, years: 101 },
      { ...base, monthly: Number.NaN },
      { ...base, rate: Number.POSITIVE_INFINITY },
    ]) {
      const result = definition.compute(input, context)
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the SIP figures.",
      })
    }
    expect(
      definition.compute({ ...base, monthly: 0, initial: 0 }, context).blocks[0],
    ).toMatchObject({ body: "Enter a monthly amount or a starting amount." })
  })

  it("ships the SIP preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "sip-calculator",
      name: "SIP Calculator",
      category: "utilities",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.monthly).toMatchObject({ type: "number", default: 5000 })
    expect(meta.fields.rate).toMatchObject({ type: "number", default: 12 })
    expect(meta.fields.years).toMatchObject({ type: "number", default: 10 })
  })
})
