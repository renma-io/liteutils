import { describe, expect, it } from "vitest"
import type { CodeBlock, SwatchesBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const swatches = (blocks: ReadonlyArray<{ readonly kind: string }>): ReadonlyArray<SwatchesBlock> =>
  blocks.filter((block): block is SwatchesBlock => block.kind === "swatches")

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

describe("palette-generator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    const groups = swatches(result.blocks)
    expect(groups).toHaveLength(3)
    expect(groups[0]?.colors).toEqual([
      { value: "#F4A261", label: "Base" },
      { value: "#61B3F4", label: "Complement" },
    ])
    expect(groups[1]?.colors).toHaveLength(5)
    expect(groups[1]?.colors[0]).toEqual({ value: "#CB8751", label: "Shade 1" })
    expect(groups[1]?.colors.at(-1)).toEqual({ value: "#291B10", label: "Shade 5" })
    expect(groups[2]?.colors).toHaveLength(5)
    expect(groups[2]?.colors[0]).toEqual({ value: "#F6B27B", label: "Tint 1" })
    expect(groups[2]?.colors.at(-1)).toEqual({ value: "#FDF0E5", label: "Tint 5" })
    expect(result.primaryText).toContain("--palette-base: #F4A261;")
    expect(result.primaryText).toContain("--palette-shade-5: #291B10;")
    expect(codeOf(result.blocks).code).toBe(result.primaryText)
  })

  it("matches a known triadic harmony", () => {
    const result = computeWith(definition, {
      base: "#2A9D8F",
      harmony: "triadic",
      steps: 1,
    })

    const groups = swatches(result.blocks)
    expect(groups[0]?.colors).toEqual([
      { value: "#2A9D8F", label: "Base" },
      { value: "#8F2A9D", label: "Triad +120" },
      { value: "#9D8F2A", label: "Triad +240" },
    ])
    expect(groups[1]?.colors).toHaveLength(1)
    expect(groups[2]?.colors).toHaveLength(1)
  })

  it("builds all twelve shades and tints at the top of the range", () => {
    const result = computeWith(definition, { steps: 12 })
    const groups = swatches(result.blocks)

    expect(groups[1]?.colors).toHaveLength(12)
    expect(groups[2]?.colors).toHaveLength(12)
    expect(result.primaryText).toContain("--palette-shade-12")
    expect(result.primaryText).toContain("--palette-tint-12")
  })

  it("returns a notice for a CSS color the legacy parser did not know", () => {
    const result = computeWith(definition, { base: "aliceblue" })

    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That base color could not be read.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("palette-generator has no legacyOptions")

    expect(legacyOptions({}, "palette-generator")).toEqual({
      base: "#F4A261",
      harmony: "complementary",
      steps: 5,
    })
    expect(
      legacyOptions({ base: "#2A9D8F", harmony: "tetradic", steps: "9" }, "palette-generator"),
    ).toEqual({ base: "#2A9D8F", harmony: "tetradic", steps: 9 })
    expect(legacyOptions({ harmony: "bogus", steps: "99" }, "palette-generator")).toEqual({
      base: "#F4A261",
      harmony: "complementary",
      steps: 12,
    })
  })

  it("ships the contract preset with complete copy and a chainable CSS output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "palette-generator",
      name: "Palette Generator",
      category: "design",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("css")
    expect(meta.fields.base).toMatchObject({ type: "color", default: "#F4A261" })
    expect(meta.fields.harmony).toMatchObject({ type: "choice", default: "complementary" })
    expect(meta.fields.steps).toMatchObject({ type: "number", default: 5, min: 1, max: 12 })
  })
})
