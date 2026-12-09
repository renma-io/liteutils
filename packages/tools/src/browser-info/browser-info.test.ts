import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { runPresetDefaults } from "@liteutils/toolkit/testing"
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

describe("browser-info", () => {
  it("reads the current tab without a field or a network request", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(metricOf(result.blocks).label).toBe("Browser")
    expect(metricOf(result.blocks).value.length).toBeGreaterThan(0)
    const labels = statsOf(result.blocks).items.map((item) => item.label)
    expect(labels).toContain("Timezone")
    expect(labels).toContain("Viewport")
    expect(labels).toContain("CPU cores")
    expect(result.primaryText).toContain("Browser:")
    expect(result.blocks.at(-1)).toMatchObject({ kind: "notice", tone: "info" })
  })

  it("is a non-chainable, non-prerendered compute page", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.chain).toBe(false)
    expect(meta.nondeterministic).toBe(true)
    expect(meta.fields).toEqual({})
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "browser-info",
      name: "Browser Info",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
  })
})
