import { describe, expect, it } from "vitest"
import type { CodeBlock, SwatchesBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const swatchesOf = (blocks: ReadonlyArray<{ readonly kind: string }>): SwatchesBlock => {
  const block = blocks[0]
  if (block?.kind !== "swatches") throw new Error("the first block is not a swatches block")
  return block as SwatchesBlock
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

describe("color-tools", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("#F4A261")
    expect(swatchesOf(result.blocks).colors).toEqual([{ value: "#F4A261", label: "Marigold" }])
    expect(tableOf(result.blocks).rows).toEqual([
      ["HEX", "#F4A261"],
      ["RGB", "rgb(244,162,97)"],
      ["HSL", "hsl(27, 87%, 67%)"],
      ["HSV", "hsv(27, 60%, 96%)"],
      ["OKLCH", "oklch(0.781 0.127 57.9)"],
      ["Alpha", "100%"],
    ])
    expect(codeOf(result.blocks).code).toContain("--color: #F4A261;")
  })

  it("matches a known teal conversion", () => {
    const result = computeWith(definition, { color: "#2A9D8F", name: "Teal" })

    expect(result.primaryText).toBe("#2A9D8F")
    expect(swatchesOf(result.blocks).colors).toEqual([{ value: "#2A9D8F", label: "Teal" }])
    expect(tableOf(result.blocks).rows.slice(1, 5)).toEqual([
      ["RGB", "rgb(42,157,143)"],
      ["HSL", "hsl(173, 58%, 39%)"],
      ["HSV", "hsv(173, 73%, 62%)"],
      ["OKLCH", "oklch(0.63 0.101 183)"],
    ])
  })

  it("reads rgb(), hsl() and named colors", () => {
    expect(computeWith(definition, { color: "rgb(255, 0, 0)" }).primaryText).toBe("#FF0000")
    expect(computeWith(definition, { color: "hsl(120, 100%, 25%)" }).primaryText).toBe("#008000")
    expect(computeWith(definition, { color: "teal" }).primaryText).toBe("#008080")
  })

  it("keeps the alpha channel in the HEX value and reports its percentage", () => {
    const result = computeWith(definition, { color: "#F4A26180" })
    const rows = tableOf(result.blocks).rows

    expect(result.primaryText).toBe("#F4A26180")
    expect(rows).toContainEqual(["Alpha", "50.2%"])
  })

  it("returns a notice for a CSS color the legacy parser did not know", () => {
    const result = computeWith(definition, { color: "aliceblue" })

    expect(result.primaryText).toBeUndefined()
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That color could not be read.",
    })
  })

  it("maps every legacy option and its fallback", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("color-tools has no legacyOptions")

    expect(legacyOptions({}, "color-tools")).toEqual({ color: "#F4A261", name: "Marigold" })
    expect(legacyOptions({ color: "#2A9D8F", name: "Teal" }, "color-tools")).toEqual({
      color: "#2A9D8F",
      name: "Teal",
    })
    expect(legacyOptions({ color: "  " }, "color-tools")).toEqual({
      color: "#F4A261",
      name: "Marigold",
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "color-tools",
      name: "Color Picker",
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
    expect(meta.fields.color).toMatchObject({ type: "color", default: "#F4A261" })
    expect(meta.fields.name).toMatchObject({ type: "text", default: "Marigold" })
  })
})
