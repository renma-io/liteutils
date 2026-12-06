import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "vat-calculator",
  locale: "en-US",
} as const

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

describe("vat-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$100.00 net · $20.00 tax · $120.00 gross")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Tax",
      value: "$20.00",
      caption: "Added 20.00% tax to $100.00",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Net", value: "$100.00" },
      { label: "Tax", value: "$20.00" },
      { label: "Gross", value: "$120.00" },
      { label: "Rate", value: "20.00%" },
    ])
  })

  it("removes tax from a gross amount by dividing by one plus the rate", () => {
    const result = computeWith(definition, { amount: 120, rate: 20, mode: "remove" })

    expect(result.primaryText).toBe("$100.00 net · $20.00 tax · $120.00 gross")
    expect(metricOf(result.blocks).caption).toBe("Removed 20.00% tax from $120.00")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Net", value: "$100.00" },
      { label: "Tax", value: "$20.00" },
      { label: "Gross", value: "$120.00" },
      { label: "Rate", value: "20.00%" },
    ])
  })

  it("keeps fractional rates, a zero amount and a zero rate finite", () => {
    const fractional = computeWith(definition, { amount: 80, rate: 7.5, mode: "add" })
    expect(fractional.primaryText).toBe("$80.00 net · $6.00 tax · $86.00 gross")

    const zero = computeWith(definition, { amount: 0, rate: 0, mode: "remove" })
    expect(zero.primaryText).toBe("$0.00 net · $0.00 tax · $0.00 gross")
    expect(metricOf(zero.blocks).value).toBe("$0.00")
  })

  it("returns a notice for a negative amount or rate", () => {
    expect(
      definition.compute({ amount: -1, rate: 20, mode: "add" }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the amount.",
      body: "The amount cannot be negative.",
    })
    expect(
      definition.compute({ amount: 100, rate: -1, mode: "add" }, context).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the tax rate.",
      body: "The tax rate cannot be negative.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("vat-calculator has no legacyOptions")

    expect(legacyOptions({}, "vat-calculator")).toEqual({ amount: 100, rate: 20, mode: "add" })
    expect(legacyOptions({ amount: "250", rate: "7.5", mode: "remove" }, "vat-calculator")).toEqual(
      { amount: 250, rate: 7.5, mode: "remove" },
    )
    expect(
      legacyOptions({ amount: "free", rate: "lots", mode: "sideways" }, "vat-calculator"),
    ).toEqual({ amount: 100, rate: 20, mode: "add" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "vat-calculator",
      name: "VAT / GST / Sales Tax Calculator",
      category: "business",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.amount).toMatchObject({ type: "number", default: 100, min: 0 })
    expect(meta.fields.rate).toMatchObject({ type: "number", default: 20, min: 0, max: 100 })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "add" })
  })
})
