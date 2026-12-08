import { describe, expect, it } from "vitest"
import type { MetricBlock, NoticeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const first = <T extends { readonly kind: string }>(
  blocks: ReadonlyArray<{ readonly kind: string }>,
  kind: T["kind"],
): T => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as T
}

const noticeOf = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block
}

describe("ratio-calculator", () => {
  it("covers both inventory rows with their locked modes", () => {
    expect(meta.id).toBe("ratio-calculator")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["ratio-calculator", "Ratio Calculator", "utilities"],
      ["proportion-calculator", "Proportion Calculator", "utilities"],
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["ratio", "proportion"])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    expect(results[0]?.primaryText).toBe("16 : 9")
    expect(first<MetricBlock>(results[0]?.blocks ?? [], "metric").value).toBe("16 : 9")
    expect(results[1]?.primaryText).toBe("D = 6")
    expect(first<MetricBlock>(results[1]?.blocks ?? [], "metric").value).toBe("D = 6")
  })

  it("simplifies 1920:1080 and scales it to 16:9", () => {
    const result = computeWith(definition, { mode: "ratio", a: 1920, b: 1080, c: 16 })
    expect(result.primaryText).toBe("16 : 9")
    const stats = first<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "Divisor", value: "120" })
    expect(stats.items).toContainEqual({ label: "Decimal", value: "0.5625" })
    expect(stats.items).toContainEqual({ label: "Scale", value: "16 : 9" })
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows[2]).toEqual(["× 3", "48 : 27"])
  })

  it("solves simple and decimal proportions", () => {
    const simple = computeWith(definition, { mode: "proportion", a: 2, b: 3, c: 4 })
    expect(simple.primaryText).toBe("D = 6")
    const decimal = computeWith(definition, { mode: "proportion", a: 1.5, b: 2.5, c: 3 })
    expect(decimal.primaryText).toBe("D = 5")
  })

  it("simplifies a decimal ratio to its lowest whole form", () => {
    const result = computeWith(definition, { mode: "ratio", a: 1.5, b: 0.5, c: 3 })
    expect(result.primaryText).toBe("3 : 1")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "Scale",
      value: "3 : 1",
    })
  })

  it("returns a notice when the first term is zero", () => {
    expect(noticeOf(computeWith(definition, { mode: "ratio", a: 0 })).title).toBe(
      "The first term cannot be zero.",
    )
  })

  it("maps the legacy options with mode-aware fallbacks", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("ratio-calculator has no legacyOptions")
    expect(legacy({}, "proportion-calculator")).toMatchObject({
      mode: "proportion",
      a: 2,
      b: 3,
      c: 4,
    })
    expect(legacy({ a: "5.5", b: "2", c: "11" }, "ratio-calculator")).toMatchObject({
      mode: "ratio",
      a: 5.5,
      b: 2,
      c: 11,
    })
  })
})
