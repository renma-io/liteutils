import { describe, expect, it } from "vitest"
import type {
  Block,
  MetricBlock,
  NoticeBlock,
  StatsBlock,
  TableBlock,
  ValuesOf,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

type FieldValues = ValuesOf<typeof meta.fields>

const baseValues: FieldValues = {
  mode: "cpc",
  spend: 1000,
  clicks: 50,
  impressions: 20000,
  conversions: 4,
  revenue: 4000,
  currency: "USD",
}

const full = (overrides: Partial<FieldValues> = {}): FieldValues => ({
  ...baseValues,
  ...overrides,
})

const context = {
  now: new Date(0),
  random: () => 0.5,
  presetSlug: "cpc-calculator",
  locale: "en-US",
} as const

const metricOf = (blocks: ReadonlyArray<Block>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block
}

const statsOf = (blocks: ReadonlyArray<Block>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block
}

const tableOf = (blocks: ReadonlyArray<Block>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block
}

const noticeOf = (blocks: ReadonlyArray<Block>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block
}

describe("ad-metrics", () => {
  it("runs every preset and answers with the selected metric", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(5)
    const expected = [
      ["Cost per click", "$20.00", "$1,000.00 spend · 50 clicks", "$20.00 per click"],
      [
        "Cost per 1,000 impressions",
        "$50.00",
        "$1,000.00 spend · 20,000 impressions",
        "$50.00 CPM",
      ],
      ["Click-through rate", "0.25%", "50 clicks · 20,000 impressions", "0.25% click-through rate"],
      [
        "ROAS",
        "4×",
        "$4,000.00 revenue · $1,000.00 spend",
        "4× return on ad spend · $3,000.00 net",
      ],
      ["Conversion rate", "8%", "4 conversions · 50 clicks", "8% conversion rate"],
    ] as const
    for (const [index, result] of results.entries()) {
      const preset = meta.presets[index]
      if (preset === undefined) throw new Error(`missing preset ${index}`)
      const [label, value, caption, text] = expected[index] ?? ["", "", "", ""]
      expect(metricOf(result.blocks), preset.slug).toMatchObject({ label, value, caption })
      expect(result.primaryText, preset.slug).toBe(text)
    }
  })

  it("calculates each metric from a second known set", () => {
    const cpc = computeWith(definition, { mode: "cpc", spend: 500, clicks: 200 })
    expect(metricOf(cpc.blocks).value).toBe("$2.50")
    expect(statsOf(cpc.blocks).items).toEqual([
      { label: "Ad spend", value: "$500.00" },
      { label: "Clicks", value: "200" },
      { label: "Cost per 100 clicks", value: "$250.00" },
      { label: "Cost per 1,000 clicks", value: "$2,500.00" },
    ])

    const cpm = computeWith(definition, { mode: "cpm", spend: 2500, impressions: 500000 })
    expect(metricOf(cpm.blocks).value).toBe("$5.00")
    expect(cpm.primaryText).toBe("$5.00 CPM")

    const ctr = computeWith(definition, { mode: "ctr", clicks: 500, impressions: 100000 })
    expect(metricOf(ctr.blocks).value).toBe("0.5%")
    expect(statsOf(ctr.blocks).items).toContainEqual({
      label: "Clicks per 1,000 impressions",
      value: "5",
    })

    const roas = computeWith(definition, { mode: "roas", spend: 500, revenue: 2500 })
    expect(metricOf(roas.blocks).value).toBe("5×")
    expect(statsOf(roas.blocks).items).toEqual([
      { label: "Revenue", value: "$2,500.00" },
      { label: "Ad spend", value: "$500.00" },
      { label: "Net return", value: "$2,000.00" },
      { label: "ROI", value: "400%" },
    ])

    const conversion = computeWith(definition, { mode: "conversion", clicks: 200, conversions: 10 })
    expect(metricOf(conversion.blocks).value).toBe("5%")
    expect(statsOf(conversion.blocks).items).toContainEqual({
      label: "Clicks per conversion",
      value: "20",
    })
  })

  it("keeps a sub-cent per-click cost visible instead of rounding to zero", () => {
    const result = computeWith(definition, { mode: "cpc", spend: 0.05, clicks: 100 })
    expect(metricOf(result.blocks).value).toBe("$0.00050")
    expect(result.primaryText).toBe("$0.00050 per click")
  })

  it("treats zero, negative, fractional and impossible inputs as notices", () => {
    const cases: ReadonlyArray<readonly [Partial<FieldValues>, string]> = [
      [{ mode: "cpc", spend: 0 }, "Ad spend must be above zero."],
      [{ mode: "cpc", clicks: 0 }, "Clicks must be above zero."],
      [{ mode: "cpm", impressions: 0 }, "Impressions must be above zero."],
      [{ mode: "ctr", impressions: 0 }, "Impressions must be above zero."],
      [{ mode: "ctr", clicks: 101, impressions: 100 }, "Clicks cannot exceed impressions."],
      [{ mode: "roas", spend: 0 }, "Ad spend must be above zero."],
      [{ mode: "conversion", clicks: 0 }, "Clicks must be above zero."],
      [{ mode: "conversion", clicks: 10, conversions: 11 }, "Conversions cannot exceed clicks."],
      [{ mode: "cpc", spend: -1 }, "Ad spend must be zero or more."],
      [{ mode: "cpc", clicks: 2.5 }, "Clicks must be a whole number."],
      [{ mode: "cpm", impressions: Number.NaN }, "Impressions must be zero or more."],
      [{ mode: "cpc", spend: Number.POSITIVE_INFINITY }, "Ad spend must be zero or more."],
      [{ mode: "roas", revenue: -0.01 }, "Revenue must be zero or more."],
    ]
    for (const [overrides, message] of cases) {
      const result = definition.compute(full(overrides), context)
      expect(result.blocks[0], message).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Check the advertising figures.",
        body: message,
      })
    }
  })

  it("keeps zero results valid where the arithmetic allows them", () => {
    const ctr = computeWith(definition, { mode: "ctr", clicks: 0, impressions: 20000 })
    expect(metricOf(ctr.blocks).value).toBe("0%")
    expect(ctr.primaryText).toBe("0% click-through rate")

    const conversion = computeWith(definition, { mode: "conversion", clicks: 50, conversions: 0 })
    expect(metricOf(conversion.blocks).value).toBe("0%")
    expect(statsOf(conversion.blocks).items).toContainEqual({
      label: "Clicks per conversion",
      value: "n/a (no conversions)",
    })

    const roas = computeWith(definition, { mode: "roas", spend: 1000, revenue: 0 })
    expect(metricOf(roas.blocks).value).toBe("0×")
    expect(statsOf(roas.blocks).items).toContainEqual({ label: "ROI", value: "-100%" })
  })

  it("includes the source and rounding notice on every metric", () => {
    for (const slug of [
      "cpc-calculator",
      "cpm-calculator",
      "ctr-calculator",
      "roas-calculator",
      "conversion-rate",
    ]) {
      const result = runPresetDefaults(definition)[meta.presets.findIndex((p) => p.slug === slug)]
      if (result === undefined) throw new Error(`no result for ${slug}`)
      const info = result.blocks.filter((block) => block.kind === "notice")[0]
      expect(info, slug).toMatchObject({ kind: "notice", tone: "info" })
      expect(info?.kind === "notice" ? info.body : "", slug).toContain("six significant digits")
      expect(info?.kind === "notice" ? info.body : "", slug).toContain("four decimal places")
    }
  })

  it("declares the five presets, plain names and original copy", () => {
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "cpc-calculator",
      "cpm-calculator",
      "ctr-calculator",
      "roas-calculator",
      "conversion-rate",
    ])
    for (const preset of meta.presets) {
      expect(preset.category).toBe("business")
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
      expect(preset.copy.faq.some((entry) => /notice|zero|round/iu.test(entry.a))).toBe(true)
    }
    expect(meta.presets[0]).toMatchObject({
      name: "CPC Calculator",
      locked: { mode: "cpc" },
    })
    expect(meta.presets[1]).toMatchObject({
      name: "CPM Calculator",
      locked: { mode: "cpm" },
    })
    expect(meta.presets[2]).toMatchObject({
      name: "CTR Calculator",
      locked: { mode: "ctr" },
    })
    expect(meta.presets[3]).toMatchObject({
      name: "ROAS Calculator",
      locked: { mode: "roas" },
    })
    expect(meta.presets[4]).toMatchObject({
      name: "Conversion Rate Calculator",
      locked: { mode: "conversion" },
    })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "cpc" })
    expect(meta.fields.spend).toMatchObject({ type: "number", default: 1000 })
    expect(meta.fields.clicks).toMatchObject({ type: "number", default: 50 })
    expect(meta.fields.impressions).toMatchObject({ type: "number", default: 20000 })
    expect(meta.fields.conversions).toMatchObject({ type: "number", default: 4 })
    expect(meta.fields.revenue).toMatchObject({ type: "number", default: 4000 })
  })

  it("uses a table for each metric and the shared info notice", () => {
    const results = runPresetDefaults(definition)
    for (const result of results) {
      expect(result.blocks.some((block) => block.kind === "table")).toBe(true)
      expect(noticeOf(result.blocks).tone).toBe("info")
    }
  })
})
