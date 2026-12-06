import { describe, expect, it } from "vitest"
import type { MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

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

describe("typography-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("16 px = 1 rem")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Converted",
      value: "1 rem",
      caption: "16 px · root 16 px · parent 16 px",
    })
    expect(tableOf(result.blocks).columns).toEqual([
      { label: "Unit" },
      { label: "Value", align: "end" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["Pixels", "16 px"],
      ["Root em", "1 rem"],
      ["Em", "1 em"],
      ["Points", "12 pt"],
      ["Percent", "100%"],
    ])
  })

  it("converts rem, em, points and percent through the shared pixel value", () => {
    const rem = computeWith(definition, {
      value: 2,
      fromUnit: "rem",
      toUnit: "px",
      rootSize: 16,
      parentSize: 16,
    })
    expect(rem.primaryText).toBe("2 rem = 32 px")
    expect(metricOf(rem.blocks).value).toBe("32 px")

    const em = computeWith(definition, {
      value: 2.5,
      fromUnit: "em",
      toUnit: "px",
      rootSize: 16,
      parentSize: 20,
    })
    expect(em.primaryText).toBe("2.5 em = 50 px")

    const points = computeWith(definition, {
      value: 12,
      fromUnit: "pt",
      toUnit: "percent",
      rootSize: 16,
      parentSize: 20,
    })
    expect(points.primaryText).toBe("12 pt = 80 percent")
  })

  it("keeps a zero value finite and clamps a tiny reference size", () => {
    const zero = computeWith(definition, {
      value: 0,
      fromUnit: "px",
      toUnit: "rem",
      rootSize: 16,
      parentSize: 16,
    })
    expect(zero.primaryText).toBe("0 px = 0 rem")
    expect(metricOf(zero.blocks).value).toBe("0 rem")
    expect(tableOf(zero.blocks).rows[4]).toEqual(["Percent", "0%"])

    const tiny = definition.compute(
      { value: 1, fromUnit: "rem", toUnit: "px", rootSize: 0, parentSize: 16 },
      {
        now: new Date(2026, 11, 4),
        random: () => 0.5,
        presetSlug: "typography-converter",
        locale: "en-US",
      },
    )
    expect(tiny.primaryText).toBe("1 rem = 0.01 px")
    expect(metricOf(tiny.blocks).caption).toContain("root 0.01 px")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("typography-converter has no legacyOptions")

    expect(legacyOptions({}, "typography-converter")).toEqual({
      value: 16,
      fromUnit: "px",
      toUnit: "rem",
      rootSize: 16,
      parentSize: 16,
    })
    expect(
      legacyOptions(
        {
          value: "24",
          fromUnit: "pt",
          toUnit: "em",
          rootSize: "20",
          parentSize: "18",
        },
        "typography-converter",
      ),
    ).toEqual({
      value: 24,
      fromUnit: "pt",
      toUnit: "em",
      rootSize: 20,
      parentSize: 18,
    })
    expect(
      legacyOptions(
        { value: "wide", fromUnit: "furlong", toUnit: "", rootSize: "x", parentSize: "-2" },
        "typography-converter",
      ),
    ).toEqual({
      value: 16,
      fromUnit: "px",
      toUnit: "rem",
      rootSize: 16,
      parentSize: -2,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "typography-converter",
      name: "Typography Converter",
      category: "utilities",
      alsoIn: ["design"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "number", default: 16, min: 0 })
    expect(meta.fields.fromUnit).toMatchObject({ type: "choice", default: "px" })
    expect(meta.fields.toUnit).toMatchObject({ type: "choice", default: "rem" })
    expect(meta.fields.rootSize).toMatchObject({ type: "number", default: 16, min: 1 })
    expect(meta.fields.parentSize).toMatchObject({ type: "number", default: 16, min: 1 })
  })
})
