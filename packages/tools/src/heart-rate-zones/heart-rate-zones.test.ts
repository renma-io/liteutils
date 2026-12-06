import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "heart-rate-zones",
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

describe("heart-rate-zones", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Max HR: 190 bpm (220 − 30)")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Max HR",
      value: "190 bpm",
      caption: "220 − 30 · reserve 190 bpm",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "50–60%", "95–114 bpm", "Very light"],
      ["2", "60–70%", "114–133 bpm", "Light"],
      ["3", "70–80%", "133–152 bpm", "Moderate"],
      ["4", "80–90%", "152–171 bpm", "Hard"],
      ["5", "90–100%", "171–190 bpm", "Maximum"],
    ])
  })

  it("uses a measured max HR and a resting reserve", () => {
    const result = computeWith(definition, { method: "max", maxHr: 200, restingHr: 50 })
    expect(result.primaryText).toBe("Max HR: 200 bpm (entered max HR)")
    expect(metricOf(result.blocks).caption).toBe("entered max HR · reserve 150 bpm")
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "50–60%", "125–140 bpm", "Very light"],
      ["2", "60–70%", "140–155 bpm", "Light"],
      ["3", "70–80%", "155–170 bpm", "Moderate"],
      ["4", "80–90%", "170–185 bpm", "Hard"],
      ["5", "90–100%", "185–200 bpm", "Maximum"],
    ])
  })

  it("uses the age formula and clamps a negative resting rate to zero", () => {
    const result = definition.compute(
      { method: "age", age: 40, maxHr: 190, restingHr: -10 },
      context,
    )
    expect(result.primaryText).toBe("Max HR: 180 bpm (220 − 40)")
    expect(metricOf(result.blocks).caption).toBe("220 − 40 · reserve 180 bpm")
    expect(tableOf(result.blocks).rows[4]).toEqual(["5", "90–100%", "162–180 bpm", "Maximum"])
  })

  it("returns a notice for impossible age, max and resting values", () => {
    const fractional = computeWith(definition, { age: 30.5 })
    expect(fractional.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the age.",
    })

    const lowMax = definition.compute(
      { method: "max", age: 30, maxHr: 90, restingHr: 0 },
      context,
    )
    expect(lowMax.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the max HR.",
      body: "Max HR must be between 100 and 230 bpm.",
    })

    const restingTooHigh = definition.compute(
      { method: "max", age: 30, maxHr: 190, restingHr: 190 },
      context,
    )
    expect(restingTooHigh.blocks[0]).toMatchObject({
      kind: "notice",
      title: "Check the resting HR.",
      body: "Resting HR must be lower than max HR.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("heart-rate-zones has no legacyOptions")

    expect(legacyOptions({}, "heart-rate-zones")).toEqual({
      method: "age",
      age: 30,
      maxHr: 190,
      restingHr: 0,
    })
    expect(
      legacyOptions(
        { method: "max", age: "42", maxHr: "200", restingHr: "55" },
        "heart-rate-zones",
      ),
    ).toEqual({ method: "max", age: 42, maxHr: 200, restingHr: 55 })
    expect(
      legacyOptions(
        { method: "bogus", age: "old", maxHr: "fast", restingHr: "slow" },
        "heart-rate-zones",
      ),
    ).toEqual({ method: "age", age: 30, maxHr: 190, restingHr: 0 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "heart-rate-zones",
      name: "Heart Rate Zones",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.method).toMatchObject({ type: "choice", default: "age" })
    expect(meta.fields.restingHr).toMatchObject({ type: "number", default: 0, min: 0, max: 150 })
  })
})
