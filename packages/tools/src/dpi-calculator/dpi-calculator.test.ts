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

describe("dpi-calculator", () => {
  it("covers both inventory rows with their locked directions", () => {
    expect(meta.id).toBe("dpi-calculator")
    expect(meta.kind).toBe("compute")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["dpi-calculator", "DPI & Print Size", "design"],
      ["resolution-calculator", "Resolution Calculator", "utilities"],
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["dpi", "resolution"])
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
    expect(results[0]?.primaryText).toBe("2,400 × 3,000 px")
    expect(first<MetricBlock>(results[0]?.blocks ?? [], "metric").caption).toBe(
      "300 DPI · 8 × 10 in · 7.2 MP",
    )
    expect(results[1]?.primaryText).toBe("300 DPI")
    expect(first<MetricBlock>(results[1]?.blocks ?? [], "metric").label).toBe("Resolution")
  })

  it("matches a known print size and reports the table", () => {
    const result = computeWith(definition, {
      mode: "dpi",
      printWidth: 4,
      printHeight: 6,
      unit: "in",
      dpi: 300,
    })
    expect(result.primaryText).toBe("1,200 × 1,800 px")
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows[0]).toEqual(["4 × 6 in", "1,200 × 1,800 px", "2.16 MP"])
    const stats = first<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "Megapixels", value: "2.16 MP" })
    expect(stats.items).toContainEqual({ label: "Uncompressed RGB", value: "6.18 MB" })
  })

  it("converts centimetres before multiplying by DPI", () => {
    const result = computeWith(definition, {
      mode: "dpi",
      printWidth: 10,
      printHeight: 15,
      unit: "cm",
      dpi: 300,
    })
    expect(result.primaryText).toBe("1,181 × 1,772 px")
    expect(first<StatsBlock>(result.blocks, "stats").items).toContainEqual({
      label: "In inches",
      value: "3.94 × 5.91 in",
    })
  })

  it("calculates DPI from pixels and print size, and warns about a ratio mismatch", () => {
    const matching = computeWith(definition, {
      mode: "resolution",
      pixelWidth: 2400,
      pixelHeight: 3600,
      printWidth: 8,
      printHeight: 12,
      unit: "in",
    })
    expect(matching.primaryText).toBe("300 DPI")
    expect(matching.blocks.some((block) => block.kind === "notice")).toBe(false)

    const mismatched = computeWith(definition, {
      mode: "resolution",
      pixelWidth: 3000,
      pixelHeight: 2400,
      printWidth: 10,
      printHeight: 10,
      unit: "in",
    })
    expect(mismatched.primaryText).toBe("300 × 240 DPI")
    const notice = mismatched.blocks.find((block) => block.kind === "notice")
    expect(notice?.kind).toBe("notice")
  })

  it("returns notices for empty dimensions and an unsafe pixel count", () => {
    expect(
      noticeOf(
        computeWith(definition, {
          mode: "dpi",
          printWidth: 10_000,
          printHeight: 10_000,
          dpi: 9600,
        }),
      ).title,
    ).toBe("That print would be too large to calculate safely.")
    expect(
      noticeOf(
        computeWith(definition, {
          mode: "resolution",
          pixelWidth: 90_000,
          pixelHeight: 90_000,
        }),
      ).title,
    ).toBe("Those pixel dimensions are outside the safe range.")
  })
})
