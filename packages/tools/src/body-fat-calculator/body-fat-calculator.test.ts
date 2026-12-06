import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "body-fat-calculator",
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

describe("body-fat-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Body fat: 16.1%")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Body fat",
      value: "16.1%",
      caption: "Navy tape method · Fitness band",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Fat mass", value: "12.9 kg" },
      { label: "Lean mass", value: "67.1 kg" },
      { label: "Band", value: "Fitness (ACE ranges; screening only)" },
    ])
  })

  it("uses the female formula with waist, hip and neck", () => {
    const result = computeWith(definition, {
      sex: "female",
      height: 165,
      waist: 75,
      neck: 32,
      hip: 100,
      weight: 60,
    })
    expect(result.primaryText).toBe("Body fat: 29.9%")
    expect(metricOf(result.blocks).caption).toBe("Navy tape method · Average band")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Fat mass", value: "18 kg" },
      { label: "Lean mass", value: "42 kg" },
      { label: "Band", value: "Average (ACE ranges; screening only)" },
    ])
  })

  it("ignores the hip value for the male formula", () => {
    const withHip = computeWith(definition, { hip: 250 })
    const withoutHip = computeWith(definition, { hip: 30 })
    expect(withHip.primaryText).toBe(withoutHip.primaryText)
    expect(withHip.primaryText).toBe("Body fat: 16.1%")
  })

  it("returns a notice when a tape measurement cannot work", () => {
    const waistTooSmall = definition.compute(
      { sex: "male", height: 180, waist: 38, neck: 38, hip: 95, weight: 80 },
      context,
    )
    expect(waistTooSmall.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the measurements.",
    })
    expect(waistTooSmall.primaryText).toBeUndefined()

    const noHip = definition.compute(
      { sex: "female", height: 165, waist: 75, neck: 32, hip: 0, weight: 60 },
      context,
    )
    expect(noHip.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Hip must be greater than zero for the female Navy formula.",
    })

    const zeroHeight = definition.compute(
      { sex: "male", height: 0, waist: 85, neck: 38, hip: 95, weight: 80 },
      context,
    )
    expect(zeroHeight.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Height must be greater than zero.",
    })
  })

  it("rejects an out-of-range estimate instead of returning a negative body fat", () => {
    const result = definition.compute(
      { sex: "male", height: 100, waist: 250, neck: 20, hip: 95, weight: 80 },
      context,
    )
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "These measurements fall outside the Navy formula's range. Re-check the tape values.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("body-fat-calculator has no legacyOptions")

    expect(legacyOptions({}, "body-fat-calculator")).toEqual({
      sex: "male",
      height: 180,
      waist: 85,
      neck: 38,
      hip: 95,
      weight: 80,
    })
    expect(
      legacyOptions(
        {
          sex: "female",
          height: "165",
          waist: "75",
          neck: "32",
          hip: "100",
          weight: "60",
        },
        "body-fat-calculator",
      ),
    ).toEqual({ sex: "female", height: 165, waist: 75, neck: 32, hip: 100, weight: 60 })
    expect(
      legacyOptions(
        {
          sex: "other",
          height: "tall",
          waist: "wide",
          neck: "thick",
          hip: "round",
          weight: "heavy",
        },
        "body-fat-calculator",
      ),
    ).toEqual({ sex: "male", height: 180, waist: 85, neck: 38, hip: 95, weight: 80 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "body-fat-calculator",
      name: "Body Fat Calculator",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.sex).toMatchObject({ type: "choice", default: "male" })
    expect(meta.fields.hip).toMatchObject({ type: "number", default: 95, min: 30, max: 250 })
  })
})
