import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "salary-calculator",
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

describe("salary-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("$62,400.00")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Annual",
      value: "$62,400.00",
      caption: "From $30.00/hour · 2,080 paid hours",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Hourly", value: "$30.00" },
      { label: "Weekly", value: "$1,200.00" },
      { label: "Monthly", value: "$5,200.00" },
      { label: "Paid hours/year", value: "2,080 (40 h/week × 52 weeks)" },
    ])
  })

  it("converts an annual salary back to hourly and monthly pay", () => {
    const result = computeWith(definition, {
      mode: "annual",
      annualSalary: 80_000,
      hoursPerWeek: 40,
      weeksPerYear: 52,
    })

    expect(result.primaryText).toBe("$80,000.00")
    expect(metricOf(result.blocks).caption).toBe("From $80,000.00 a year · 2,080 paid hours")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Hourly", value: "$38.46" },
      { label: "Weekly", value: "$1,538.46" },
      { label: "Monthly", value: "$6,666.67" },
      { label: "Paid hours/year", value: "2,080 (40 h/week × 52 weeks)" },
    ])
  })

  it("honours a changed hourly rate and paid weeks", () => {
    expect(computeWith(definition, { hourlyRate: 45 }).primaryText).toBe("$93,600.00")
    expect(computeWith(definition, { hourlyRate: 30, weeksPerYear: 50 }).primaryText).toBe(
      "$60,000.00",
    )
    expect(statsOf(computeWith(definition, { hoursPerWeek: 37.5 }).blocks).items[3]?.value).toBe(
      "1,950 (37.5 h/week × 52 weeks)",
    )
  })

  it("returns a notice for zero pay and impossible hours", () => {
    expect(computeWith(definition, { hourlyRate: 0 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the hourly rate.",
      body: "Enter an hourly rate above zero.",
    })
    expect(computeWith(definition, { mode: "annual", annualSalary: 0 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the annual salary.",
      body: "Enter an annual salary above zero.",
    })
    expect(
      definition.compute(
        {
          mode: "hourly",
          hourlyRate: 30,
          annualSalary: 62_400,
          hoursPerWeek: 0,
          weeksPerYear: 52,
        },
        context,
      ).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the hours.",
      body: "Hours per week must be above zero.",
    })
    expect(
      definition.compute(
        {
          mode: "hourly",
          hourlyRate: 30,
          annualSalary: 62_400,
          hoursPerWeek: 169,
          weeksPerYear: 52,
        },
        context,
      ).blocks[0],
    ).toMatchObject({
      kind: "notice",
      title: "Check the hours.",
      body: "A week only has 168 hours.",
    })
    expect(
      definition.compute(
        {
          mode: "hourly",
          hourlyRate: 30,
          annualSalary: 62_400,
          hoursPerWeek: 40,
          weeksPerYear: 54,
        },
        context,
      ).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the weeks.",
      body: "Keep paid weeks at 53 or less.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("salary-calculator has no legacyOptions")

    expect(legacyOptions({}, "salary-converter")).toEqual({
      mode: "hourly",
      hourlyRate: 30,
      annualSalary: 62_400,
      hoursPerWeek: 40,
      weeksPerYear: 52,
    })
    expect(
      legacyOptions(
        {
          mode: "annual",
          hourlyRate: "45",
          annualSalary: "80000",
          hoursPerWeek: "37.5",
          weeksPerYear: "50",
        },
        "salary-converter",
      ),
    ).toEqual({
      mode: "annual",
      hourlyRate: 45,
      annualSalary: 80_000,
      hoursPerWeek: 37.5,
      weeksPerYear: 50,
    })
    expect(
      legacyOptions(
        {
          mode: "bogus",
          hourlyRate: "none",
          annualSalary: "lots",
          hoursPerWeek: "many",
          weeksPerYear: "all",
        },
        "salary-converter",
      ),
    ).toEqual({
      mode: "hourly",
      hourlyRate: 30,
      annualSalary: 62_400,
      hoursPerWeek: 40,
      weeksPerYear: 52,
    })
  })

  it("ships the renamed contract preset and keeps the old slug as an alias", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "salary-calculator",
      name: "Salary Calculator",
      category: "business",
      alsoIn: ["utilities"],
      legacySlugs: ["salary-converter"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "hourly" })
    expect(meta.fields.hourlyRate).toMatchObject({ type: "number", default: 30 })
    expect(meta.fields.annualSalary).toMatchObject({ type: "number", default: 62_400 })
    expect(meta.fields.hoursPerWeek).toMatchObject({
      type: "number",
      default: 40,
      min: 1,
      max: 168,
    })
    expect(meta.fields.weeksPerYear).toMatchObject({
      type: "number",
      default: 52,
      min: 1,
      max: 53,
    })
  })
})
