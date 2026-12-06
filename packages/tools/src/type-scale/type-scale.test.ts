import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks[0]
  if (block?.kind !== "table") throw new Error("the first block is not a table block")
  return block as TableBlock
}

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const DEFAULT_CSS = [
  ":root {",
  "  --text-1: 1rem; /* 16px */",
  "  --text-2: 1.25rem; /* 20px */",
  "  --text-3: 1.5625rem; /* 25px */",
  "  --text-4: 1.9531rem; /* 31.25px */",
  "  --text-5: 2.4414rem; /* 39.06px */",
  "  --text-6: 3.0518rem; /* 48.83px */",
  "}",
  "",
  ".text-1 { font-size: 1rem; }",
  ".text-2 { font-size: 1.25rem; }",
  ".text-3 { font-size: 1.5625rem; }",
  ".text-4 { font-size: 1.9531rem; }",
  ".text-5 { font-size: 2.4414rem; }",
  ".text-6 { font-size: 3.0518rem; }",
].join("\n")

describe("type-scale", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "16px base · 1.25 ratio · 6 steps",
        "",
        "Scale",
        "  Step  1  16px  1rem",
        "  Step  2  20px  1.25rem",
        "  Step  3  25px  1.5625rem",
        "  Step  4  31.25px  1.9531rem",
        "  Step  5  39.06px  2.4414rem",
        "  Step  6  48.83px  3.0518rem",
        "",
        "CSS",
        ...DEFAULT_CSS.split("\n"),
      ].join("\n"),
    )
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "16px", "1rem", ".text-1 { font-size: 1rem; }"],
      ["2", "20px", "1.25rem", ".text-2 { font-size: 1.25rem; }"],
      ["3", "25px", "1.5625rem", ".text-3 { font-size: 1.5625rem; }"],
      ["4", "31.25px", "1.9531rem", ".text-4 { font-size: 1.9531rem; }"],
      ["5", "39.06px", "2.4414rem", ".text-5 { font-size: 2.4414rem; }"],
      ["6", "48.83px", "3.0518rem", ".text-6 { font-size: 3.0518rem; }"],
    ])
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "css",
      fileName: "type-scale.css",
      code: DEFAULT_CSS,
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Steps", value: "6" },
      { label: "Base", value: "16px" },
      { label: "Ratio", value: "1.25" },
    ])
  })

  it("honours a custom base, ratio and step count", () => {
    const result = computeWith(definition, { base: 18, ratio: 1.5, steps: 3 })
    expect(result.primaryText?.split("\n").slice(0, 5)).toEqual([
      "18px base · 1.5 ratio · 3 steps",
      "",
      "Scale",
      "  Step  1  18px  1.125rem",
      "  Step  2  27px  1.6875rem",
    ])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Steps", value: "3" },
      { label: "Base", value: "18px" },
      { label: "Ratio", value: "1.5" },
    ])
  })

  it("uses a single step for the minimum", () => {
    const result = computeWith(definition, { steps: 1 })
    expect(tableOf(result.blocks).rows).toHaveLength(1)
    expect(result.primaryText?.split("\n")[0]).toBe("16px base · 1.25 ratio · 1 steps")
  })

  it("clamps legacy values into the field ranges before computing", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("type-scale has no legacyOptions")
    const minimum = computeWith(
      definition,
      legacyOptions({ base: "0", ratio: "0", steps: "0" }, "type-scale"),
    )
    expect(statsOf(minimum.blocks).items).toEqual([
      { label: "Steps", value: "1" },
      { label: "Base", value: "1px" },
      { label: "Ratio", value: "1.01" },
    ])
    const maximum = computeWith(
      definition,
      legacyOptions({ base: "999", ratio: "9", steps: "999" }, "type-scale"),
    )
    expect(statsOf(maximum.blocks).items).toEqual([
      { label: "Steps", value: "24" },
      { label: "Base", value: "256px" },
      { label: "Ratio", value: "4" },
    ])
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("type-scale has no legacyOptions")
    expect(legacyOptions({}, "type-scale")).toEqual({ base: 16, ratio: 1.25, steps: 6 })
    expect(legacyOptions({ base: "18", ratio: "1.333", steps: "8" }, "type-scale")).toEqual({
      base: 18,
      ratio: 1.333,
      steps: 8,
    })
    expect(legacyOptions({ baseSize: "20", scale: "1.5", count: "5" }, "type-scale")).toEqual({
      base: 20,
      ratio: 1.5,
      steps: 5,
    })
    expect(legacyOptions({ base: "nope", ratio: "nope", steps: "nope" }, "type-scale")).toEqual({
      base: 16,
      ratio: 1.25,
      steps: 6,
    })
  })

  it("ships the contract preset with complete copy and a chainable CSS output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "type-scale",
      name: "Type Scale",
      category: "design",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("css")
    expect(meta.fields.base).toMatchObject({ type: "number", default: 16, min: 1, max: 256 })
    expect(meta.fields.ratio).toMatchObject({ type: "number", default: 1.25, min: 1.01, max: 4 })
    expect(meta.fields.steps).toMatchObject({ type: "number", default: 6, min: 1, max: 24 })
  })
})
