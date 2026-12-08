import { describe, expect, it } from "vitest"
import type { MetricBlock, SvgBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { PHI, goldenSides } from "./ratio.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

describe("golden-ratio", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Short side",
      value: "618.03",
    })
    expect(result.primaryText).toContain("Long side: 1,000")
    expect(result.primaryText).toContain("Ratio: 1.618034")
    const svg = result.blocks.find((block) => block.kind === "svg") as SvgBlock | undefined
    expect(svg?.alt).toContain("golden rectangle")
  })

  it("solves from the long side, short side and total", () => {
    const fromLong = goldenSides(1000, "width")
    expect(fromLong.long).toBe(1000)
    expect(fromLong.short).toBeCloseTo(618.03398875, 8)
    expect(fromLong.total).toBeCloseTo(1618.03398875, 8)

    const fromShort = goldenSides(618.03398875, "height")
    expect(fromShort.long).toBeCloseTo(1000, 8)

    const split = goldenSides(1000, "split")
    expect(split.long).toBeCloseTo(618.03398875, 8)
    expect(split.short).toBeCloseTo(381.96601125, 8)
    expect(split.long / split.short).toBeCloseTo(PHI, 10)
    expect(split.long + split.short).toBeCloseTo(1000, 10)
  })

  it("shows the long side or the long part depending on the mode", () => {
    expect(metricOf(computeWith(definition, { mode: "height", value: 500 }).blocks)).toMatchObject({
      label: "Long side",
      value: "809.02",
    })
    expect(metricOf(computeWith(definition, { mode: "split", value: 500 }).blocks)).toMatchObject({
      label: "Long part",
      value: "309.02",
    })
    const split = computeWith(definition, { mode: "split", value: 500 })
    expect(split.primaryText).toContain("Short side: 190.98")
  })

  it("returns a notice for zero, a negative value or a non-finite value", () => {
    for (const value of [0, -1]) {
      const result = definition.compute(
        { value, mode: "width" },
        { now: new Date(), random: () => 0.5, presetSlug: "golden-ratio", locale: "en-US" },
      )
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "That measurement cannot make a golden rectangle.",
      })
    }
    expect(() => goldenSides(Number.NaN, "width")).toThrow(/positive/u)
  })

  it("ships the calculator preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "golden-ratio",
      name: "Golden Ratio Calculator",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "number", default: 1000 })
  })
})
