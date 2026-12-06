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

describe("pace-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("5:00 /km")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Pace",
      value: "5:00 /km",
      caption: "8:03 /mi · 12.0 km/h · 7.5 mph",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Speed", value: "12.0 km/h · 7.5 mph" },
      { label: "Finish", value: "50:00 over 10 km" },
      { label: "Distance", value: "10 km (10 km)" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["5K", "5.00 km", "25:00"],
      ["10K", "10.00 km", "50:00"],
      ["Half marathon", "21.10 km", "1:45:29"],
      ["Marathon", "42.20 km", "3:30:59"],
    ])
  })

  it("solves time from a pace and keeps the same finish time", () => {
    const result = computeWith(definition, { mode: "pace", pace: "5:00", distance: 10 })

    expect(result.primaryText).toBe("5:00 /km")
    expect(statsOf(result.blocks).items[1]?.value).toBe("50:00 over 10 km")
  })

  it("uses miles for both the distance and the pace", () => {
    const result = computeWith(definition, {
      mode: "pace",
      pace: "8:00",
      distance: 10,
      distanceUnit: "mi",
    })

    expect(result.primaryText).toBe("8:00 /mi")
    expect(metricOf(result.blocks).caption).toBe("4:58 /km · 12.1 km/h · 7.5 mph")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Speed", value: "12.1 km/h · 7.5 mph" },
      { label: "Finish", value: "1:20:00 over 10 mi" },
      { label: "Distance", value: "10 mi (16.09 km)" },
    ])
  })

  it("converts a mile finish time back to a pace", () => {
    const result = computeWith(definition, {
      mode: "time",
      distance: 10,
      distanceUnit: "mi",
      hours: 1,
      minutes: 20,
      seconds: 0,
    })

    expect(result.primaryText).toBe("8:00 /mi")
    expect(metricOf(result.blocks).caption).toBe("4:58 /km · 12.1 km/h · 7.5 mph")
  })

  it("returns a notice for no finish time, an invalid pace or a bad distance", () => {
    expect(computeWith(definition, { hours: 0, minutes: 0, seconds: 0 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the finish time.",
    })
    expect(computeWith(definition, { mode: "pace", pace: "five" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the pace.",
    })
    expect(computeWith(definition, { mode: "pace", pace: "0:00" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the pace.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("pace-calculator has no legacyOptions")

    expect(legacyOptions({}, "pace-calculator")).toEqual({
      mode: "time",
      distance: 10,
      distanceUnit: "km",
      hours: 0,
      minutes: 50,
      seconds: 0,
      pace: "5:00",
    })
    expect(
      legacyOptions(
        {
          mode: "pace",
          distance: "6.2",
          distanceUnit: "mi",
          hours: "1",
          minutes: "20",
          seconds: "30",
          pace: " 8:00 ",
        },
        "pace-calculator",
      ),
    ).toEqual({
      mode: "pace",
      distance: 6.2,
      distanceUnit: "mi",
      hours: 1,
      minutes: 20,
      seconds: 30,
      pace: " 8:00 ",
    })
    expect(
      legacyOptions(
        {
          mode: "bogus",
          distance: "far",
          distanceUnit: "bogus",
          hours: "-1",
          minutes: "-5",
          seconds: "-20",
        },
        "pace-calculator",
      ),
    ).toEqual({
      mode: "time",
      distance: 10,
      distanceUnit: "km",
      hours: 0,
      minutes: 0,
      seconds: 0,
      pace: "5:00",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "pace-calculator",
      name: "Pace Calculator",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "time" })
    expect(meta.fields.distance).toMatchObject({ type: "number", default: 10 })
    expect(meta.fields.hours).toMatchObject({
      type: "number",
      default: 0,
      visibleWhen: { field: "mode", is: ["time"] },
    })
    expect(meta.fields.pace).toMatchObject({
      type: "text",
      default: "5:00",
      visibleWhen: { field: "mode", is: ["pace"] },
    })
  })
})
