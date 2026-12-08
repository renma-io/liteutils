import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import { formatHex } from "../_shared/color.ts"
import definition, { parseColorList, simulateColor } from "./index.ts"
import { meta } from "./meta.ts"

const errorTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

describe("color-blindness-simulator", () => {
  it("lists the original page and the image-palette check", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["color-blindness-simulator", "Color Blindness Simulator", "design"],
      ["image-color-blindness", "Image Color Blindness Check", "images"],
    ])
    const image = meta.presets[1]
    expect(image).not.toHaveProperty("alsoIn")
    expect(image?.description.length).toBeGreaterThanOrEqual(20)
    expect(image?.description.length).toBeLessThanOrEqual(120)
    expect(image?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(image?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(image?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    expect(image?.defaults).toEqual({ simulation: "all" })
  })

  it("runs every preset's defaults through all four types", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    for (const result of results) expect(result.primaryText).toContain("Color blind preview")
  })

  it("previews the default palette through all four types", () => {
    const result = runPresetDefaults(definition)[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toContain("Color blind preview · 3 colors")
    expect(result.primaryText).toContain("original       ████ #E76F51")
    expect(result.primaryText).toContain("protanopia     ████ #BFBE59")
    expect(result.primaryText).toContain("deuteranopia   ████ #C5CC5B")
    expect(result.primaryText).toContain("tritanopia     ████ #E35F61")
    expect(result.primaryText).toContain("achromatopsia  ████ #929292")
  })

  it("selects one simulation and parses functional colour syntax", () => {
    const result = computeWith(definition, {
      simulation: "deuteranopia",
      text: "rgb(231, 111, 81)\n#2A9D8F",
    })
    expect(result.primaryText).toContain("Color blind preview · 2 colors")
    expect(result.primaryText).toContain("deuteranopia")
    expect(result.primaryText).not.toContain("protanopia")
    expect(parseColorList("white, red")).toHaveLength(2)
  })

  it("simulates a single colour with the frozen linear matrices", () => {
    const [red] = parseColorList("#E76F51")
    if (red === undefined) throw new Error("red did not parse")
    expect(formatHex(simulateColor(red, "protanopia"))).toBe("#BFBE59")
    expect(formatHex(simulateColor(red, "achromatopsia"))).toBe("#929292")
  })

  it("returns an error notice for an empty or unreadable list", () => {
    expect(errorTitle(computeWith(definition, { text: "" }))).toBe(
      "Paste at least one color to preview.",
    )
    expect(errorTitle(computeWith(definition, { text: "not-a-color" }))).toBe(
      "Paste at least one color to preview.",
    )
  })

  it("maps the legacy simulation option and falls back on unknown values", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("color-blindness-simulator has no legacyOptions")
    expect(legacy({}, "color-blindness-simulator")).toEqual({ simulation: "all" })
    expect(legacy({ simulation: "TRITANOPIA" }, "color-blindness-simulator")).toEqual({
      simulation: "tritanopia",
    })
    expect(legacy({ simulation: "night" }, "color-blindness-simulator")).toEqual({
      simulation: "all",
    })
  })
})
