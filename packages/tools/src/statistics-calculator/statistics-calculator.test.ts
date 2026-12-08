import { describe, expect, it } from "vitest"
import type { MetricBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition, {
  meanOf,
  medianOf,
  parseNumbers,
  percentileOf,
  standardDeviationOf,
  varianceOf,
} from "./index.ts"
import { meta } from "./meta.ts"

const metric = (result: ReturnType<typeof computeWith>): MetricBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block
}

const stats = (result: ReturnType<typeof computeWith>): StatsBlock => {
  const block = result.blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block
}

const notice = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block
}

const stat = (result: ReturnType<typeof computeWith>, label: string): string | undefined =>
  stats(result).items.find((item) => item.label === label)?.value

describe("statistics-calculator", () => {
  it("covers the three inventory rows with locked modes", () => {
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "percentile-calculator",
      "standard-deviation",
      "statistics-calculator",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Percentile Calculator",
      "Standard Deviation Calculator",
      "Statistics Calculator",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual([
      "percentile",
      "stddev",
      "summary",
    ])
    expect(meta.presets.map((preset) => preset.category)).toEqual(["data", "data", "data"])
    expect(meta.presets.map((preset) => ("alsoIn" in preset ? preset.alsoIn : undefined))).toEqual([
      ["developer"],
      undefined,
      ["utilities"],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) expect(result.blocks.length).toBeGreaterThan(0)
    expect(metric(results[0] as ReturnType<typeof computeWith>).label).toBe("P90 percentile")
    expect(metric(results[1] as ReturnType<typeof computeWith>).label).toBe(
      "Sample standard deviation",
    )
    expect(metric(results[2] as ReturnType<typeof computeWith>).label).toBe("Mean")
  })

  it("matches known summary values", () => {
    const result = computeWith(definition, {
      mode: "summary",
      data: "1, 2, 3, 4",
      deviation: "sample",
      sort: true,
    })
    expect(metric(result)).toMatchObject({ label: "Mean", value: "2.5" })
    expect(stat(result, "Median")).toBe("2.5")
    expect(stat(result, "Q1")).toBe("1.75")
    expect(stat(result, "Q3")).toBe("3.25")
    expect(stat(result, "Interquartile range")).toBe("1.5")
    expect(stat(result, "Sample variance")).toBe("1.666667")
    expect(stat(result, "Sample standard deviation")).toBe("1.290994")
    expect(stat(result, "Mode")).toBe("1, 2, 3, 4")
    expect(result.primaryText).toContain("Mean: 2.5")
  })

  it("computes the sample and population deviations and a percentile", () => {
    expect(meanOf([2, 2, 3, 4, 9])).toBe(4)
    expect(medianOf([2, 2, 3, 4, 9])).toBe(3)
    expect(percentileOf([1, 2, 3, 4], 90)).toBe(3.7)
    expect(varianceOf([2, 2, 3, 4, 9], "sample")).toBe(8.5)
    expect(standardDeviationOf([2, 2, 3, 4, 9], "population")).toBeCloseTo(2.607681, 5)

    const sample = computeWith(definition, {
      mode: "stddev",
      data: "2 2 3 4 9",
      deviation: "sample",
    })
    expect(metric(sample).value).toBe("2.915476")
    expect(stat(sample, "Variance")).toBe("8.5")
    const population = computeWith(definition, {
      mode: "stddev",
      data: "2 2 3 4 9",
      deviation: "population",
    })
    expect(metric(population).label).toBe("Population standard deviation")
    expect(metric(population).value).toBe("2.607681")

    const p90 = computeWith(definition, {
      mode: "percentile",
      data: "1, 2, 3, 4",
      percentile: 90,
    })
    expect(metric(p90)).toMatchObject({ label: "P90 percentile", value: "3.7" })
    expect(stat(p90, "Interpolated rank")).toBe("3.7")
  })

  it("handles a single value and rejects unusable input", () => {
    const single = computeWith(definition, { mode: "summary", data: "7" })
    expect(metric(single).value).toBe("7")
    expect(stat(single, "Sample standard deviation")).toBe("not defined")

    const sample = computeWith(definition, { mode: "stddev", data: "7", deviation: "sample" })
    expect(notice(sample).title).toBe("Add at least two numbers.")
    const population = computeWith(definition, {
      mode: "stddev",
      data: "7",
      deviation: "population",
    })
    expect(metric(population).value).toBe("0")

    expect(notice(computeWith(definition, { mode: "summary", data: "" })).title).toBe(
      "Enter some numbers.",
    )
    expect(
      notice(computeWith(definition, { mode: "summary", data: "1, 2, cat, 4" })).title,
    ).toBe("Those are not all numbers.")
    expect(parseNumbers("1, 2, cat, 4")).toEqual({ ok: false, bad: ["cat"] })
    expect(parseNumbers("1e2; -3.5 | 4")).toEqual({ ok: true, numbers: [100, -3.5, 4] })
  })

  it("maps the legacy record with safe defaults", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("statistics-calculator has no legacyOptions")
    expect(legacy({}, "statistics-calculator")).toEqual({
      mode: "summary",
      data: "12, 7, 9, 15, 22, 7, 18",
      deviation: "sample",
      percentile: 90,
      sort: true,
    })
    expect(
      legacy(
        { mode: "stddev", data: "1 2", deviation: "population", percentile: "250", sort: "off" },
        "standard-deviation",
      ),
    ).toEqual({
      mode: "stddev",
      data: "1 2",
      deviation: "population",
      percentile: 99,
      sort: false,
    })
  })
})
