import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const context = {
  now: new Date(2026, 11, 4),
  random: () => 0.5,
  presetSlug: "grocery-scaler",
  locale: "en-US",
} as const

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

describe("grocery-scaler", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("4 onions\n1000g mince\n2 tin tomatoes\n4 tbsp olive oil")
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Scaled",
      value: "×2",
      caption: "4 list lines",
    })
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "text",
      code: "4 onions\n1000g mince\n2 tin tomatoes\n4 tbsp olive oil",
      fileName: "scaled-shopping-list.txt",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Scale factor", value: "×2" },
      { label: "List lines", value: "4" },
    ])
  })

  it("scales decimals and comma decimals like the legacy multiplier", () => {
    const result = computeWith(definition, {
      text: "1,5 cups milk\n0.25 tsp salt",
      factor: 1.5,
    })
    expect(result.primaryText).toBe("2.25 cups milk\n0.38 tsp salt")
    expect(metricOf(result.blocks).value).toBe("×1.5")
    expect(metricOf(result.blocks).caption).toBe("2 list lines")
  })

  it("keeps blank lines and normalises CRLF exactly like the legacy list", () => {
    const result = computeWith(definition, { text: "2 eggs\r\n\r\n100 g sugar", factor: 2 })
    expect(result.primaryText).toBe("4 eggs\n\n200 g sugar")
  })

  it("asks for a list instead of throwing on empty input", () => {
    const result = computeWith(definition, { text: "   \n ", factor: 2 })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add the shopping list.",
    })
    expect(result.primaryText).toBeUndefined()
  })

  it("clamps a tiny factor to the legacy minimum", () => {
    const result = definition.compute({ text: "100g flour", factor: 0 }, context)
    expect(result.primaryText).toBe("1g flour")
    expect(metricOf(result.blocks).value).toBe("×0.01")
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("grocery-scaler has no legacyOptions")

    expect(legacyOptions({}, "grocery-scaler")).toEqual({ factor: 2 })
    expect(legacyOptions({ factor: "1.5" }, "grocery-scaler")).toEqual({ factor: 1.5 })
    expect(legacyOptions({ factor: "many" }, "grocery-scaler")).toEqual({ factor: 2 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "grocery-scaler",
      name: "Grocery Scaler",
      category: "kitchen",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.layout).toBe("split-text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.factor).toMatchObject({ type: "number", default: 2, min: 0.1 })
  })
})
