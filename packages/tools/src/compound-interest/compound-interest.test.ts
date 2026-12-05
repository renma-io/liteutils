import { describe, expect, it } from "vitest"
import type {
  ChartBlock,
  FieldSpec,
  MetricBlock,
  Result,
  StatsBlock,
  TableBlock,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (result: Result): MetricBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block
}

const statsOf = (result: Result): StatsBlock => {
  const block = result.blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block
}

const chartOf = (result: Result): ChartBlock => {
  const block = result.blocks.find((candidate) => candidate.kind === "chart")
  if (block?.kind !== "chart") throw new Error("the result has no chart block")
  return block
}

const tableOf = (result: Result): TableBlock => {
  const block = result.blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block
}

describe("compound-interest", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)

    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result)).toEqual({
      kind: "metric",
      label: "Balance after 20 years",
      value: "$144,572.72",
    })
    expect(result.primaryText).toBe("$144,572.72")
    expect(tableOf(result).rows.at(-1)).toEqual(["Y20", "$58,000.00", "$86,572.72", "$144,572.72"])
  })

  it("matches a known yearly-compounding value", () => {
    const result = computeWith(definition, {
      principal: 1000,
      rate: 5,
      years: 10,
      compounding: "yearly",
      deposit: 0,
    })

    expect(result.primaryText).toBe("$1,628.89")
    expect(metricOf(result)).toEqual({
      kind: "metric",
      label: "Balance after 10 years",
      value: "$1,628.89",
    })
    expect(statsOf(result).items).toEqual([
      { label: "You put in", value: "$1,000.00" },
      { label: "Interest earned", value: "$628.89" },
      { label: "Effective annual rate", value: "5%" },
    ])
  })

  it("matches a known quarterly-compounding value", () => {
    const result = computeWith(definition, {
      principal: 1000,
      rate: 10,
      years: 2,
      compounding: "quarterly",
      deposit: 0,
    })

    expect(result.primaryText).toBe("$1,218.40")
    expect(statsOf(result).items).toEqual([
      { label: "You put in", value: "$1,000.00" },
      { label: "Interest earned", value: "$218.40" },
      { label: "Effective annual rate", value: "10.381%" },
    ])
  })

  it("adds monthly deposits to the balance and the paid-in total", () => {
    const result = computeWith(definition, {
      principal: 10_000,
      rate: 7,
      years: 20,
      compounding: "monthly",
      deposit: 200,
      depositEvery: "month",
    })

    expect(result.primaryText).toBe("$144,572.72")
    expect(statsOf(result).items).toEqual([
      { label: "You put in", value: "$58,000.00" },
      { label: "Interest earned", value: "$86,572.72" },
      { label: "Effective annual rate", value: "7.229%" },
    ])
  })

  it("treats a yearly deposit as the same amount spread over the periods", () => {
    const monthly = computeWith(definition, {
      years: 5,
      compounding: "monthly",
      deposit: 200,
      depositEvery: "month",
    })
    const yearly = computeWith(definition, {
      years: 5,
      compounding: "monthly",
      deposit: 2400,
      depositEvery: "year",
    })

    expect(yearly.primaryText).toBe(monthly.primaryText)
    expect(tableOf(yearly).rows).toEqual(tableOf(monthly).rows)
  })

  it("builds a year-by-year chart and table", () => {
    const result = computeWith(definition, {
      principal: 1000,
      rate: 5,
      years: 10,
      compounding: "yearly",
      deposit: 0,
    })
    const chart = chartOf(result)
    const table = tableOf(result)

    expect(chart).toMatchObject({
      title: "Where the balance comes from",
      type: "stacked-bar",
      format: "currency",
      currency: "USD",
    })
    expect(chart.categories).toEqual(["Y1", "Y2", "Y3", "Y4", "Y5", "Y6", "Y7", "Y8", "Y9", "Y10"])
    expect(chart.series[0]?.values).toEqual(Array.from({ length: 10 }, () => 1000))
    expect(chart.series[1]?.values.at(-1)).toBeCloseTo(628.8946267774422, 10)
    expect(table.columns).toEqual([
      { label: "Year" },
      { label: "Paid in", align: "end" },
      { label: "Interest", align: "end" },
      { label: "Balance", align: "end" },
    ])
    expect(table.rows.at(-1)).toEqual(["Y10", "$1,000.00", "$628.89", "$1,628.89"])
  })

  it("returns a zero answer instead of throwing at the zero boundary", () => {
    const result = computeWith(definition, {
      principal: 0,
      rate: 0,
      years: 1,
      compounding: "monthly",
      deposit: 0,
    })

    expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
    expect(result.primaryText).toBe("$0.00")
    expect(metricOf(result).value).toBe("$0.00")
    expect(statsOf(result).items).toEqual([
      { label: "You put in", value: "$0.00" },
      { label: "Interest earned", value: "$0.00" },
      { label: "Effective annual rate", value: "0%" },
    ])
    expect(chartOf(result).categories).toEqual(["Y1"])
    expect(chartOf(result).series.map((series) => series.values)).toEqual([[0], [0]])
    expect(tableOf(result).rows).toEqual([["Y1", "$0.00", "$0.00", "$0.00"]])
  })

  it("declares the contract fields and defaults", () => {
    expect(Object.keys(meta.fields)).toEqual([
      "principal",
      "rate",
      "years",
      "compounding",
      "deposit",
      "depositEvery",
    ])
    expect(meta.fields.principal).toMatchObject({
      type: "number",
      label: "Starting amount",
      default: 10_000,
      min: 0,
      step: 100,
      prefix: "$",
    })
    expect(meta.fields.rate).toMatchObject({
      type: "number",
      label: "Annual interest rate",
      default: 7,
      min: -50,
      max: 100,
      step: 0.1,
      unit: "%",
    })
    expect(meta.fields.years).toMatchObject({
      type: "number",
      label: "Time",
      default: 20,
      min: 1,
      max: 100,
      step: 1,
      unit: "years",
    })
    expect(meta.fields.compounding).toMatchObject({
      type: "choice",
      label: "Interest compounds",
      default: "monthly",
      options: [
        { value: "yearly", label: "Yearly" },
        { value: "quarterly", label: "Quarterly" },
        { value: "monthly", label: "Monthly" },
        { value: "daily", label: "Daily" },
      ],
    })
    expect(meta.fields.deposit).toMatchObject({
      type: "number",
      label: "Regular deposit",
      default: 200,
      min: 0,
      step: 10,
      prefix: "$",
    })
    expect(meta.fields.depositEvery).toMatchObject({
      type: "choice",
      label: "Deposit every",
      default: "month",
      options: [
        { value: "month", label: "Month" },
        { value: "year", label: "Year" },
      ],
    })
    const fields: ReadonlyArray<FieldSpec> = Object.values(meta.fields)
    expect(fields.filter((field) => field.type === "text" && field.primary === true)).toEqual([])
  })

  it("ships the contract preset with complete copy and a chainable output", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.presets).toHaveLength(1)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "compound-interest",
      name: "Compound Interest",
      category: "business",
      alsoIn: ["utilities"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.example).toBe(
      "$10,000 at 7% for 20 years with $200 a month → about $144,600",
    )
    expect(meta.output).toBe("text")
    expect("chain" in meta).toBe(false)
  })
})
