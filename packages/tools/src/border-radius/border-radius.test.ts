import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("border-radius", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "Rounded corners: 12px 4px 12px 4px",
        "",
        "CSS",
        "border-radius: 12px 4px 12px 4px;",
        "",
        "Preview",
        ".radius-preview {",
        "  width: 180px;",
        "  height: 180px;",
        "  background: #A495C9;",
        "  border-radius: 12px 4px 12px 4px;",
        "}",
      ].join("\n"),
    )
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "css",
      fileName: "radius.css",
      code: "border-radius: 12px 4px 12px 4px;",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Mode", value: "Rounded corners" },
      { label: "Unit", value: "Pixels" },
      { label: "Corners", value: "12 / 4 / 12 / 4" },
    ])
  })

  it("builds the organic blob with the legacy slash radii", () => {
    const result = computeWith(definition, {
      mode: "organic",
      topLeft: 30,
      topRight: 20,
      bottomRight: 10,
      bottomLeft: 5,
    })
    expect(result.primaryText).toContain("Organic blob: 30% 20% 10% 5% / 80% 90% 90% 70%")
    expect(codeOf(result.blocks).code).toBe("border-radius: 30% 20% 10% 5% / 80% 90% 90% 70%;")
    expect(statsOf(result.blocks).items[1]).toEqual({ label: "Unit", value: "Percent" })
  })

  it("uses percent in rounded mode without changing the corner order", () => {
    const result = computeWith(definition, {
      mode: "rounded",
      unit: "%",
      topLeft: 50,
      topRight: 25,
      bottomRight: 10,
      bottomLeft: 0,
    })
    expect(codeOf(result.blocks).code).toBe("border-radius: 50% 25% 10% 0%;")
    expect(statsOf(result.blocks).items[1]).toEqual({ label: "Unit", value: "Percent" })
  })

  it("trims decimals the same way as the legacy studio helper", () => {
    const result = computeWith(definition, {
      topLeft: 12.345,
      topRight: 4.5,
      bottomRight: 0,
      bottomLeft: 1.2,
    })
    expect(codeOf(result.blocks).code).toBe("border-radius: 12.35px 4.5px 0px 1.2px;")
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("border-radius has no legacyOptions")
    expect(legacyOptions({}, "border-radius")).toEqual({
      mode: "rounded",
      unit: "px",
      topLeft: 12,
      topRight: 4,
      bottomRight: 12,
      bottomLeft: 4,
    })
    expect(
      legacyOptions(
        {
          mode: "organic",
          unit: "%",
          topLeft: "30",
          topRight: "20",
          bottomRight: "10",
          bottomLeft: "5",
        },
        "border-radius",
      ),
    ).toEqual({
      mode: "organic",
      unit: "%",
      topLeft: 30,
      topRight: 20,
      bottomRight: 10,
      bottomLeft: 5,
    })
    expect(
      legacyOptions(
        {
          mode: "blob",
          unit: "em",
          topLeft: "-5",
          topRight: "600",
          bottomRight: "x",
          bottomLeft: "",
        },
        "border-radius",
      ),
    ).toEqual({
      mode: "organic",
      unit: "px",
      topLeft: 0,
      topRight: 500,
      bottomRight: 12,
      bottomLeft: 4,
    })
    expect(
      legacyOptions(
        { mode: "rounded", unit: "px", tl: "20", tr: "5", br: "20", bl: "5" },
        "border-radius",
      ),
    ).toEqual({
      mode: "rounded",
      unit: "px",
      topLeft: 20,
      topRight: 5,
      bottomRight: 20,
      bottomLeft: 5,
    })
  })

  it("ships the contract preset with complete copy and a chainable CSS output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "border-radius",
      name: "Border Radius",
      category: "design",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("css")
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "rounded" })
    expect(meta.fields.topLeft).toMatchObject({ type: "number", default: 12, min: 0, max: 500 })
  })
})
