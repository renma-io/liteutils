import { describe, expect, it } from "vitest"
import type { MetricBlock, StatsBlock, SwatchesBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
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

const swatchesOf = (blocks: ReadonlyArray<{ readonly kind: string }>): SwatchesBlock => {
  const block = blocks.find((candidate) => candidate.kind === "swatches")
  if (block?.kind !== "swatches") throw new Error("the result has no swatches block")
  return block as SwatchesBlock
}

describe("contrast-checker", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("16.61:1")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Contrast ratio",
      value: "16.61:1",
      tone: "good",
    })
    expect(swatchesOf(result.blocks).colors).toEqual([
      { value: "#111111", label: "Text" },
      { value: "#F4F0E8", label: "Background" },
    ])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Normal text AA", value: "Pass", caption: "needs 4.5:1", tone: "good" },
      { label: "Normal text AAA", value: "Pass", caption: "needs 7:1", tone: "good" },
      { label: "Large text AA", value: "Pass", caption: "needs 3:1", tone: "good" },
      { label: "Large text AAA", value: "Pass", caption: "needs 4.5:1", tone: "good" },
      { label: "Controls and graphics AA", value: "Pass", caption: "needs 3:1", tone: "good" },
    ])
  })

  it("matches the known black-on-white ratio", () => {
    const result = computeWith(definition, {
      foreground: "#000000",
      background: "#FFFFFF",
    })

    expect(result.primaryText).toBe("21:1")
    expect(metricOf(result.blocks).value).toBe("21:1")
  })

  it("fails every rule for a pair with no contrast", () => {
    const result = computeWith(definition, {
      foreground: "#777777",
      background: "#777777",
    })

    expect(result.primaryText).toBe("1:1")
    expect(statsOf(result.blocks).items.map((item) => item.value)).toEqual([
      "Fail",
      "Fail",
      "Fail",
      "Fail",
      "Fail",
    ])
  })

  it("passes large text and controls before normal text", () => {
    const result = computeWith(definition, {
      foreground: "#8A8A8A",
      background: "#FFFFFF",
    })

    expect(statsOf(result.blocks).items.map((item) => item.value)).toEqual([
      "Fail",
      "Fail",
      "Pass",
      "Fail",
      "Pass",
    ])
  })

  it("returns a notice for a CSS color the legacy parser did not know", () => {
    const result = computeWith(definition, { foreground: "aliceblue" })

    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Both colors are needed.",
    })
  })

  it("maps every legacy option and its fallback", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("contrast-checker has no legacyOptions")

    expect(legacyOptions({}, "contrast-checker")).toEqual({
      foreground: "#111111",
      background: "#F4F0E8",
    })
    expect(
      legacyOptions({ foreground: "#FFFFFF", background: "#000000" }, "contrast-checker"),
    ).toEqual({ foreground: "#FFFFFF", background: "#000000" })
    expect(legacyOptions({ foreground: " " }, "contrast-checker")).toEqual({
      foreground: "#111111",
      background: "#F4F0E8",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "contrast-checker",
      name: "Contrast Checker",
      category: "design",
      alsoIn: ["developer"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.foreground).toMatchObject({ type: "color", default: "#111111" })
    expect(meta.fields.background).toMatchObject({ type: "color", default: "#F4F0E8" })
  })
})
