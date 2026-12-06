import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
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

describe("recipe-scaler", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("300g flour\n600g tomatoes\n1.5 tsp salt")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Scaled",
      value: "4 → 6 servings",
      caption: "×1.5 · 3 ingredient lines",
    })
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "text",
      code: "300g flour\n600g tomatoes\n1.5 tsp salt",
      fileName: "scaled-recipe.txt",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Scale factor", value: "×1.5" },
      { label: "Ingredient lines", value: "3" },
    ])
  })

  it("scales decimals and comma decimals like the legacy multiplier", () => {
    const result = computeWith(definition, {
      text: "1,5 cups milk\n0.25 tsp salt",
      fromServings: 2,
      toServings: 6,
    })

    expect(result.primaryText).toBe("4.5 cups milk\n0.75 tsp salt")
    expect(metricOf(result.blocks).value).toBe("2 → 6 servings")
    expect(metricOf(result.blocks).caption).toBe("×3 · 2 ingredient lines")
  })

  it("keeps blank lines and normalises CRLF exactly like the legacy list", () => {
    const result = computeWith(definition, { text: "2 eggs\r\n\r\n100 g sugar" })
    expect(result.primaryText).toBe("3 eggs\n\n150 g sugar")
  })

  it("asks for ingredients instead of throwing on empty input", () => {
    const result = computeWith(definition, { text: "   \n " })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add one ingredient per line.",
    })
    expect(result.primaryText).toBeUndefined()
  })

  it("maps the old serving fields and their fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("recipe-scaler has no legacyOptions")

    expect(legacyOptions({}, "recipe-scaler")).toEqual({ fromServings: 4, toServings: 6 })
    expect(legacyOptions({ fromServings: "2", toServings: "9" }, "recipe-scaler")).toEqual({
      fromServings: 2,
      toServings: 9,
    })
    expect(legacyOptions({ fromServings: "many", toServings: "1e2" }, "recipe-scaler")).toEqual({
      fromServings: 4,
      toServings: 100,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "recipe-scaler",
      name: "Recipe Scaler",
      category: "kitchen",
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.fromServings).toMatchObject({ type: "number", default: 4, min: 1 })
    expect(meta.fields.toServings).toMatchObject({ type: "number", default: 6, min: 1 })
  })
})
