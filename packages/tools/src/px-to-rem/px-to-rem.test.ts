import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, TableBlock } from "@liteutils/toolkit"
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

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

describe("px-to-rem", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("16px = 16px = 1rem = 1em")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Rem",
      value: "1rem",
      caption: "16px · 1em at root 16px",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["Pixels", "16px"],
      ["Rem", "1rem"],
      ["Em", "1em"],
      ["Points", "12pt"],
      ["Percent of parent", "100%"],
    ])
    expect(codeOf(result.blocks)).toMatchObject({
      language: "css",
      code: ":root {\n  --size: 1rem; /* 16px */\n}\n\n.size { width: 1rem; }",
      fileName: "size.css",
    })
  })

  it("converts rem against a custom root and parent", () => {
    const result = computeWith(definition, {
      value: 2,
      unit: "rem",
      root: 20,
      parent: 16,
    })

    expect(result.primaryText).toBe("2rem = 40px = 2rem = 2.5em")
    expect(metricOf(result.blocks).caption).toBe("40px · 2.5em at root 20px")
    expect(tableOf(result.blocks).rows).toEqual([
      ["Pixels", "40px"],
      ["Rem", "2rem"],
      ["Em", "2.5em"],
      ["Points", "30pt"],
      ["Percent of parent", "250%"],
    ])
  })

  it("keeps zero and large values finite", () => {
    const zero = computeWith(definition, { value: 0 })
    expect(zero.primaryText).toBe("0px = 0px = 0rem = 0em")
    expect(metricOf(zero.blocks).value).toBe("0rem")

    const large = computeWith(definition, { value: 10000, unit: "px", root: 16 })
    expect(large.primaryText).toBe("10000px = 10000px = 625rem = 625em")
    expect(metricOf(large.blocks).value).toBe("625rem")
  })

  it("converts em against the parent size", () => {
    const result = computeWith(definition, {
      value: 1,
      unit: "em",
      root: 16,
      parent: 20,
    })
    expect(result.primaryText).toBe("1em = 20px = 1.25rem = 1em")
  })

  it("maps the old field ids, aliases and fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("px-to-rem has no legacyOptions")

    expect(legacyOptions({}, "px-to-rem")).toEqual({
      value: 16,
      unit: "px",
      root: 16,
      parent: 16,
    })
    expect(
      legacyOptions({ value: "2", unit: "REM", rootSize: "20", parentSize: "24" }, "px-to-rem"),
    ).toEqual({ value: 2, unit: "rem", root: 20, parent: 24 })
    expect(
      legacyOptions(
        { size: "1.5", amount: "9", unit: "em", root: "bad", parent: "bad" },
        "px-to-rem",
      ),
    ).toEqual({ value: 1.5, unit: "em", root: 16, parent: 16 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "px-to-rem",
      name: "Pixel to Rem Converter",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.value).toMatchObject({ type: "number", default: 16, min: 0 })
    expect(meta.fields.unit).toMatchObject({ type: "choice", default: "px" })
    expect(meta.fields.root).toMatchObject({ type: "number", default: 16, min: 1, max: 256 })
  })
})
