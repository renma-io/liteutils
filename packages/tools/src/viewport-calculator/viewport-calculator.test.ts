import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { pixelsForUnit, pixelsPerUnit, unitsForPixels } from "./viewport.ts"

const input = { width: 1440, height: 900, rootFontSize: 16 }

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

describe("viewport-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Viewport width",
      value: "22.22vw",
      caption: "320 px at 1,440 × 900 px",
    })
    expect(result.primaryText).toContain("35.56vh")
    expect(tableOf(result.blocks).rows[0]).toEqual(["1vw", "14.4 px"])
  })

  it("converts a pixel value into every unit", () => {
    const units = unitsForPixels(320, input)
    expect(units.vw).toBeCloseTo(22.222, 3)
    expect(units.vh).toBeCloseTo(35.556, 3)
    expect(units.vmin).toBeCloseTo(35.556, 3)
    expect(units.vmax).toBeCloseTo(22.222, 3)
    expect(units.rem).toBe(20)
  })

  it("converts a unit value into pixels", () => {
    expect(pixelsPerUnit(input)).toEqual({ vw: 14.4, vh: 9, vmin: 9, vmax: 14.4, rem: 16 })
    expect(pixelsForUnit(10, "vw", input)).toBe(144)
    expect(pixelsForUnit(10, "vh", input)).toBe(90)
    expect(pixelsForUnit(100, "vmin", input)).toBe(900)
    expect(pixelsForUnit(2, "rem", input)).toBe(32)
    expect(pixelsForUnit(0, "vw", input)).toBe(0)
  })

  it("shows the unit-to-pixel mode with the chosen unit", () => {
    const result = computeWith(definition, { mode: "units", amount: 10, unit: "vw" })
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Pixels",
      value: "144 px",
      caption: "10vw at 1,440 × 900 px",
    })
    expect(result.primaryText).toContain("10vw = 144 px")
  })

  it("returns a notice for a zero viewport instead of throwing", () => {
    const result = definition.compute(
      {
        mode: "pixels",
        width: 0,
        height: 900,
        rootFontSize: 16,
        pixels: 320,
        amount: 10,
        unit: "vw",
      },
      { now: new Date(), random: () => 0.5, presetSlug: "viewport-calculator", locale: "en-US" },
    )
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Those viewport values cannot be used.",
    })
  })

  it("ships the calculator preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "viewport-calculator",
      name: "Viewport Unit Calculator",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.width).toMatchObject({ type: "number", default: 1440 })
  })
})
