import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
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

describe("age-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { now: new Date(2026, 11, 4) })
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("36y 7m 22d")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Age",
      value: "36y 7m 22d",
      caption: "Born 1990-04-12 · as of 2026-12-04",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Calendar", value: "36 years, 7 months, 22 days" },
      { label: "Next birthday", value: "2027-04-12 (129 days)" },
      { label: "Total", value: "13385 days · 1912 weeks" },
    ])
  })

  it("clamps short months when the birth day does not exist", () => {
    const result = computeWith(definition, {
      birthDate: "2000-01-31",
      asOf: "2000-03-01",
    })

    expect(result.primaryText).toBe("0y 1m 1d")
    expect(statsOf(result.blocks).items[0]?.value).toBe("0 years, 1 month, 1 day")
    expect(statsOf(result.blocks).items[2]?.value).toBe("30 days · 4 weeks")
  })

  it("uses 28 February for a 29 February birthday in a non-leap year", () => {
    const result = computeWith(definition, {
      birthDate: "2000-02-29",
      asOf: "2026-12-04",
    })

    expect(result.primaryText).toBe("26y 9m 6d")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Calendar", value: "26 years, 9 months, 6 days" },
      { label: "Next birthday", value: "2027-02-28 (86 days)" },
      { label: "Total", value: "9775 days · 1396 weeks" },
    ])
    expect(result.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Born on 29 February.",
    })
  })

  it("treats today as the as-of date and rejects impossible dates", () => {
    const today = computeWith(
      definition,
      { birthDate: "1990-04-12", asOf: "" },
      { now: new Date(2026, 11, 4) },
    )
    expect(today.primaryText).toBe("36y 7m 22d")

    expect(
      computeWith(definition, { birthDate: "1990-04-12", asOf: "2026-04-11" }).primaryText,
    ).toBe("35y 11m 30d")
    expect(
      computeWith(definition, { birthDate: "2026-04-12", asOf: "2026-04-11" }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the dates.",
    })
    expect(computeWith(definition, { birthDate: "1990-02-30" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The birth date is not a real calendar date.",
    })
    expect(computeWith(definition, { birthDate: "12/04/1990" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "The birth date must use YYYY-MM-DD.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("age-calculator has no legacyOptions")

    expect(legacyOptions({}, "age-calculator")).toEqual({
      birthDate: "1990-04-12",
      asOf: "",
    })
    expect(
      legacyOptions({ birthDate: " 2000-02-29 ", asOf: " 2026-12-04 " }, "age-calculator"),
    ).toEqual({ birthDate: "2000-02-29", asOf: "2026-12-04" })
    expect(legacyOptions({ birthDate: " ", asOf: " " }, "age-calculator")).toEqual({
      birthDate: "1990-04-12",
      asOf: "",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "age-calculator",
      name: "Age Calculator",
      category: "utilities",
      alsoIn: ["health"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.birthDate).toMatchObject({ type: "text", default: "1990-04-12" })
    expect(meta.fields.asOf).toMatchObject({ type: "text", default: "" })
  })
})
