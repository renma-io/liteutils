import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "sleep-calculator",
  locale: "en-US",
} as const

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("sleep-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Bedtime 21:45 for a 07:00 wake")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Bedtime",
      value: "21:45",
      caption: "07:00 wake · 6 cycles · 15 min to fall asleep",
    })
    expect(tableOf(result.blocks)).toMatchObject({
      columns: [
        { label: "Cycles" },
        { label: "Sleep" },
        { label: "Bedtime" },
      ],
      rows: [
        ["4", "6h 00m", "00:45"],
        ["5", "7h 30m", "23:15"],
        ["6", "9h 00m", "21:45 ←"],
      ],
    })
  })

  it("solves wake times from a bedtime", () => {
    const result = computeWith(definition, { mode: "bedtime", wakeTime: "07:00", bedtime: "22:30", cycles: 5 })
    expect(result.primaryText).toBe("Wake 06:15 after a 22:30 bedtime")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Wake time",
      value: "06:15",
      caption: "22:30 bedtime · 5 cycles · 15 min to fall asleep",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["4", "6h 00m", "04:45"],
      ["5", "7h 30m", "06:15 ←"],
      ["6", "9h 00m", "07:45"],
    ])
  })

  it("accepts 12-hour times and a target cycle below the usual list", () => {
    const result = computeWith(definition, { wakeTime: "7:00 AM", cycles: 4 })
    expect(result.primaryText).toBe("Bedtime 00:45 for a 07:00 wake")
    expect(tableOf(result.blocks).rows).toEqual([
      ["4", "6h 00m", "00:45 ←"],
      ["5", "7h 30m", "23:15"],
      ["6", "9h 00m", "21:45"],
    ])
  })

  it("wraps across midnight for an early bedtime", () => {
    const result = computeWith(definition, { mode: "bedtime", bedtime: "01:00", cycles: 6 })
    expect(result.primaryText).toBe("Wake 10:15 after a 01:00 bedtime")
    expect(metricOf(result.blocks).value).toBe("10:15")
  })

  it("returns a notice for a malformed time or impossible cycle count", () => {
    const badWake = computeWith(definition, { wakeTime: "7 o'clock" })
    expect(badWake.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the time.",
      body: "Enter a wake time as HH:MM, for example 07:00.",
    })

    const badBed = definition.compute(
      { mode: "bedtime", wakeTime: "07:00", bedtime: "25:00", cycles: 6 },
      context,
    )
    expect(badBed.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Enter a bedtime as HH:MM, for example 23:00.",
    })

    const zeroCycles = definition.compute(
      { mode: "wake", wakeTime: "07:00", bedtime: "23:00", cycles: 0 },
      context,
    )
    expect(zeroCycles.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the cycles.",
      body: "Target cycles must be a whole number between 1 and 12.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("sleep-calculator has no legacyOptions")

    expect(legacyOptions({}, "sleep-calculator")).toEqual({
      mode: "wake",
      wakeTime: "07:00",
      bedtime: "23:00",
      cycles: 6,
    })
    expect(
      legacyOptions(
        { mode: "bedtime", wakeTime: "06:30", bedtime: "22:30", cycles: "5" },
        "sleep-calculator",
      ),
    ).toEqual({ mode: "bedtime", wakeTime: "06:30", bedtime: "22:30", cycles: 5 })
    expect(
      legacyOptions(
        { mode: "bogus", wakeTime: "  ", bedtime: "", cycles: "many" },
        "sleep-calculator",
      ),
    ).toEqual({ mode: "wake", wakeTime: "07:00", bedtime: "23:00", cycles: 6 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "sleep-calculator",
      name: "Sleep Calculator",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "wake" })
    expect(meta.fields.cycles).toMatchObject({ type: "number", default: 6, min: 1, max: 12 })
  })
})
