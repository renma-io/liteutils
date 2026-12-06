import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 6),
  random: () => 0.5,
  presetSlug: "step-stride",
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

describe("step-stride", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Distance: 7.50 km")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Distance",
      value: "7.50 km",
      caption: "10,000 steps · 0.75 m stride",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Steps", value: "10,000" },
      { label: "Stride", value: "0.75 m", caption: "Entered" },
      { label: "Miles", value: "4.66 mi" },
    ])
  })

  it("converts kilometres to miles and back", () => {
    const miles = computeWith(definition, { outputUnit: "mi" })
    expect(miles.primaryText).toBe("Distance: 4.66 mi")
    expect(metricOf(miles.blocks).value).toBe("4.66 mi")
    expect(statsOf(miles.blocks).items).toContainEqual({ label: "Kilometres", value: "7.50 km" })

    const longer = computeWith(definition, { stride: 0.8 })
    expect(longer.primaryText).toBe("Distance: 8.00 km")
    expect(metricOf(longer.blocks).value).toBe("8.00 km")
    expect(statsOf(longer.blocks).items).toContainEqual({ label: "Miles", value: "4.97 mi" })
  })

  it("accepts a stride in centimetres", () => {
    const inBounds = computeWith(definition, {
      steps: 5000,
      stride: 3,
      strideUnit: "cm",
    })
    expect(inBounds.primaryText).toBe("Distance: 0.15 km")

    const result = definition.compute(
      { steps: 5000, stride: 70, strideUnit: "cm", height: 175, outputUnit: "km" },
      context,
    )
    expect(result.primaryText).toBe("Distance: 3.50 km")
    expect(metricOf(result.blocks)).toMatchObject({
      value: "3.50 km",
      caption: "5,000 steps · 0.70 m stride",
    })
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Stride",
      value: "0.70 m",
      caption: "Entered",
    })
  })

  it("estimates the stride from height when stride is zero", () => {
    const result = computeWith(definition, { stride: 0, height: 175 })
    expect(result.primaryText).toBe("Distance: 7.26 km")
    expect(metricOf(result.blocks)).toMatchObject({
      value: "7.26 km",
      caption: "10,000 steps · 0.73 m stride (estimated)",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Steps", value: "10,000" },
      { label: "Stride", value: "0.73 m", caption: "Estimated from height" },
      { label: "Miles", value: "4.51 mi" },
      { label: "Height estimate", value: "175 cm × 0.415" },
    ])
  })

  it("returns a notice for impossible steps, stride or height", () => {
    const zeroSteps = definition.compute(
      { steps: 0, stride: 0.75, strideUnit: "m", height: 175, outputUnit: "km" },
      context,
    )
    expect(zeroSteps.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the step count.",
      body: "Steps must be greater than zero.",
    })

    const fractional = definition.compute(
      { steps: 100.5, stride: 0.75, strideUnit: "m", height: 175, outputUnit: "km" },
      context,
    )
    expect(fractional.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Steps must be a whole number.",
    })

    const negative = definition.compute(
      { steps: 10000, stride: -1, strideUnit: "m", height: 175, outputUnit: "km" },
      context,
    )
    expect(negative.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Stride length cannot be negative.",
    })

    const missing = definition.compute(
      { steps: 10000, stride: 0, strideUnit: "m", height: 0, outputUnit: "km" },
      context,
    )
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Enter a stride length, or a height to estimate it.",
    })

    const tooLong = definition.compute(
      { steps: 10000, stride: 400, strideUnit: "cm", height: 175, outputUnit: "km" },
      context,
    )
    expect(tooLong.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Stride length must be 3 m (300 cm) or less.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("step-stride has no legacyOptions")

    expect(legacyOptions({}, "step-stride")).toEqual({
      steps: 10000,
      stride: 0.75,
      strideUnit: "m",
      height: 175,
      outputUnit: "km",
    })
    expect(
      legacyOptions(
        {
          steps: "5000",
          stride: "70",
          strideUnit: "cm",
          height: "180",
          outputUnit: "mi",
        },
        "step-stride",
      ),
    ).toEqual({ steps: 5000, stride: 70, strideUnit: "cm", height: 180, outputUnit: "mi" })
    expect(
      legacyOptions(
        { steps: "many", stride: "wide", strideUnit: "furlong", height: "", outputUnit: "parsec" },
        "step-stride",
      ),
    ).toEqual({ steps: 10000, stride: 0.75, strideUnit: "m", height: 175, outputUnit: "km" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "step-stride",
      name: "Step Stride",
      category: "health",
      alsoIn: ["utilities"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.steps).toMatchObject({ type: "number", default: 10000, min: 1, max: 200000 })
    expect(meta.fields.stride).toMatchObject({ type: "number", default: 0.75, min: 0, max: 3 })
    expect(meta.fields.strideUnit).toMatchObject({ type: "choice", default: "m" })
    expect(meta.fields.height).toMatchObject({ type: "number", default: 175, min: 0, max: 250 })
    expect(meta.fields.outputUnit).toMatchObject({ type: "choice", default: "km" })
  })
})
