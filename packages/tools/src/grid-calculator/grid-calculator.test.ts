import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { snapToGrid } from "./grid.ts"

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

describe("grid-calculator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Snapped size",
      value: "104 px",
      caption: "13 × 8 px grid",
    })
    expect(result.primaryText).toContain("Adjustment: +4 px")
    expect(tableOf(result.blocks).rows).toHaveLength(7)
  })

  it("snaps down, up and to the nearest grid step", () => {
    expect(snapToGrid(100, 8, "nearest")).toMatchObject({ units: 13, pixels: 104, difference: 4 })
    expect(snapToGrid(100, 8, "down")).toMatchObject({ units: 12, pixels: 96, difference: -4 })
    expect(snapToGrid(100, 8, "up")).toMatchObject({ units: 13, pixels: 104, difference: 4 })
    expect(snapToGrid(98, 8, "nearest")).toMatchObject({ units: 12, pixels: 96, difference: -2 })
    expect(snapToGrid(100, 12, "nearest")).toMatchObject({ units: 8, pixels: 96, difference: -4 })
  })

  it("handles zero, exact multiples and a huge size", () => {
    expect(snapToGrid(0, 8, "nearest")).toMatchObject({ units: 0, pixels: 0, difference: 0 })
    expect(snapToGrid(64, 8, "nearest")).toMatchObject({ units: 8, pixels: 64, difference: 0 })
    expect(snapToGrid(1_000_000, 8, "nearest").pixels).toBe(1_000_000)
  })

  it("shows the chosen rounding and the adjustment", () => {
    const down = computeWith(definition, { size: 100, rounding: "down" })
    expect(metricOf(down.blocks).value).toBe("96 px")
    expect(down.primaryText).toContain("Adjustment: -4 px")
    const exact = computeWith(definition, { size: 64 })
    expect(metricOf(exact.blocks).tone).toBe("good")
  })

  it("returns a notice for a negative size instead of throwing", () => {
    const result = definition.compute(
      { size: -8, grid: 8, rounding: "nearest" },
      { now: new Date(), random: () => 0.5, presetSlug: "grid-calculator", locale: "en-US" },
    )
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Those grid values cannot be used.",
    })
  })

  it("ships the calculator preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "grid-calculator",
      name: "8px Grid Calculator",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.grid).toMatchObject({ type: "number", default: 8 })
  })
})
