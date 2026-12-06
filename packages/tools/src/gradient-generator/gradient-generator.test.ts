import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock, SwatchesBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const swatchesOf = (blocks: ReadonlyArray<{ readonly kind: string }>): SwatchesBlock => {
  const block = blocks[0]
  if (block?.kind !== "swatches") throw new Error("the first block is not a swatches block")
  return block as SwatchesBlock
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

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice block")
  return block as NoticeBlock
}

describe("gradient-generator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "linear-gradient(135deg, #F4A261, #E76F51)",
        "",
        "CSS",
        ".gradient {",
        "  background: linear-gradient(135deg, #F4A261, #E76F51);",
        "}",
        "",
        "Preview",
        ".gradient-preview {",
        "  width: 100%;",
        "  min-height: 180px;",
        "  background: linear-gradient(135deg, #F4A261, #E76F51);",
        "}",
      ].join("\n"),
    )
    expect(swatchesOf(result.blocks).colors).toEqual([
      { value: "#F4A261", label: "Stop 1" },
      { value: "#E76F51", label: "Stop 2" },
    ])
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "css",
      fileName: "gradient.css",
      code: "background: linear-gradient(135deg, #F4A261, #E76F51);",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Type", value: "linear" },
      { label: "Stops", value: "2" },
      { label: "Angle", value: "135deg" },
      { label: "Position", value: "—" },
    ])
  })

  it("builds a radial gradient with a shape and position", () => {
    const result = computeWith(definition, {
      type: "radial",
      shape: "ellipse",
      position: "50% 40%",
      colors: "#111 0%, #EEE 100%",
    })
    expect(result.primaryText?.split("\n")[0]).toBe(
      "radial-gradient(ellipse at 50% 40%, #111111 0%, #EEEEEE 100%)",
    )
    expect(statsOf(result.blocks).items[2]).toEqual({ label: "Angle", value: "—" })
    expect(statsOf(result.blocks).items[3]).toEqual({ label: "Position", value: "50% 40%" })
  })

  it("builds a conic gradient from the angle", () => {
    const result = computeWith(definition, {
      type: "conic",
      angle: 90,
      position: "center",
      colors: "red, blue",
    })
    expect(result.primaryText?.split("\n")[0]).toBe(
      "conic-gradient(from 90deg at center, #FF0000, #0000FF)",
    )
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Type", value: "conic" })
  })

  it("parses positions, bare-number percentages and alpha colors", () => {
    const result = computeWith(definition, {
      colors: "red 0%, rgba(0, 0, 0, .5) 80\nhsl(200 50% 50%) 10",
    })
    expect(result.primaryText?.split("\n")[0]).toBe(
      "linear-gradient(135deg, #FF0000 0%, rgba(0, 0, 0, 0.5) 80%, #4095BF 10%)",
    )
    expect(swatchesOf(result.blocks).colors[2]).toEqual({
      value: "#4095BF",
      label: "Stop 3 · 10%",
    })
  })

  it("skips unreadable stops but keeps the readable ones", () => {
    const result = computeWith(definition, {
      colors: "#111, not-a-color, #EEE",
    })
    expect(swatchesOf(result.blocks).colors.map((swatch) => swatch.value)).toEqual([
      "#111111",
      "#EEEEEE",
    ])
  })

  it("rejects fewer than two colors with a readable notice", () => {
    for (const colors of ["", "#111", "not-a-color, #111"]) {
      const result = computeWith(definition, { colors })
      expect(result.primaryText).toBeUndefined()
      expect(noticeOf(result.blocks)).toMatchObject({ kind: "notice", tone: "error" })
    }
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("gradient-generator has no legacyOptions")
    expect(legacyOptions({}, "gradient-generator")).toEqual({
      type: "linear",
      angle: 135,
      shape: "circle",
      position: "center",
      colors: "#F4A261, #E76F51",
    })
    expect(
      legacyOptions(
        {
          type: "RADIAL",
          angle: "45",
          shape: "Ellipse",
          position: " 50% 40% ",
          colors: "red, blue",
        },
        "gradient-generator",
      ),
    ).toEqual({
      type: "radial",
      angle: 45,
      shape: "ellipse",
      position: "50% 40%",
      colors: "red, blue",
    })
    expect(
      legacyOptions(
        {
          gradientType: "conic",
          degrees: "20",
          radialShape: "circle",
          at: "",
          colorsAndStops: " #111 , #EEE ",
        },
        "gradient-generator",
      ),
    ).toEqual({
      type: "conic",
      angle: 20,
      shape: "circle",
      position: "center",
      colors: " #111 , #EEE ",
    })
    expect(
      legacyOptions(
        { type: "bogus", angle: "900", shape: "bogus", position: "x", colors: "" },
        "gradient-generator",
      ),
    ).toEqual({
      type: "linear",
      angle: 360,
      shape: "circle",
      position: "x",
      colors: "#F4A261, #E76F51",
    })
  })

  it("ships the contract preset with complete copy and a chainable CSS output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "gradient-generator",
      name: "Gradient Generator",
      category: "design",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("css")
    expect(meta.fields.type).toMatchObject({ type: "choice", default: "linear" })
    expect(meta.fields.angle).toMatchObject({ type: "number", default: 135, min: 0, max: 360 })
    expect(meta.fields.colors).toMatchObject({ type: "text", multiline: true })
  })
})
