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

describe("tip-calculator", () => {
  it("covers both inventory rows with their starting bills", () => {
    expect(meta.id).toBe("tip-calculator")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["tip-calculator", "Tip Calculator", "utilities"],
      ["split-bill", "Split Bill Calculator", "utilities"],
    ])
    expect(meta.presets[0]?.defaults).toMatchObject({ bill: 50, people: 1 })
    expect(meta.presets[1]?.defaults).toMatchObject({ bill: 120, people: 4 })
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
    expect(results[0]?.primaryText).toBe("$59.00")
    expect(first<MetricBlock>(results[0]?.blocks ?? [], "metric")).toMatchObject({
      label: "Per person",
      value: "$59.00",
    })
    expect(results[1]?.primaryText).toBe("$35.40")
    expect(first<MetricBlock>(results[1]?.blocks ?? [], "metric").caption).toBe(
      "$141.60 total · $21.60 tip · 4 people",
    )
  })

  it("matches a known bill, tip and split", () => {
    const result = computeWith(definition, {
      bill: 100,
      tipPercent: 18,
      people: 2,
      roundUp: false,
    })
    expect(result.primaryText).toBe("$59.00")
    const stats = first<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "Tip", value: "$18.00" })
    expect(stats.items).toContainEqual({ label: "Total", value: "$118.00" })
    expect(stats.items).toContainEqual({ label: "Tip per person", value: "$9.00" })
  })

  it("rounds the total up and splits the rounded amount", () => {
    const result = computeWith(definition, {
      bill: 100,
      tipPercent: 18.5,
      people: 4,
      roundUp: true,
    })
    expect(result.primaryText).toBe("$29.75")
    const stats = first<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "Tip", value: "$19.00" })
    expect(stats.items).toContainEqual({ label: "Total", value: "$119.00" })
    expect(stats.items).toContainEqual({ label: "Effective tip", value: "19%" })
  })

  it("builds the common-rate table from the same bill", () => {
    const result = computeWith(definition, { bill: 50, tipPercent: 18, people: 1 })
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows).toEqual([
      ["10%", "$5.00", "$55.00", "$55.00"],
      ["15%", "$7.50", "$57.50", "$57.50"],
      ["18%", "$9.00", "$59.00", "$59.00"],
      ["20%", "$10.00", "$60.00", "$60.00"],
      ["25%", "$12.50", "$62.50", "$62.50"],
    ])
  })

  it("handles a zero bill and rejects impossible inputs", () => {
    const zero = computeWith(definition, { bill: 0, tipPercent: 20, people: 2 })
    expect(zero.primaryText).toBe("$0.00")
    expect(first<StatsBlock>(zero.blocks, "stats").items).toContainEqual({
      label: "Effective tip",
      value: "0%",
    })
    const context = {
      now: new Date(),
      random: () => 0.5,
      presetSlug: "tip-calculator",
      locale: "en-US",
    }
    const base = { bill: 50, tipPercent: 18, people: 1, roundUp: false }
    expect(noticeOf(definition.compute({ ...base, people: 0 }, context)).title).toBe(
      "At least one person must pay.",
    )
    expect(noticeOf(definition.compute({ ...base, tipPercent: 120 }, context)).title).toBe(
      "Enter a tip between 0% and 100%.",
    )
  })

  it("maps the legacy options with safe bounds", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("tip-calculator has no legacyOptions")
    expect(legacy({}, "tip-calculator")).toEqual({
      bill: 50,
      tipPercent: 18,
      people: 1,
      roundUp: false,
    })
    expect(
      legacy({ bill: "80", tip: "200", people: "0", roundUp: "on" }, "split-bill"),
    ).toMatchObject({ bill: 80, tipPercent: 100, people: 1, roundUp: true })
  })
})
