import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { labelSize, outputNameForFormat, placeholderSvg } from "./placeholder.ts"
import { context } from "../_shared/fileFixtures.ts"

type PlaceholderValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<PlaceholderValues> = {}): PlaceholderValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const svgValues = (overrides: Partial<PlaceholderValues> = {}) => {
  const base = values(overrides)
  return {
    width: base.width,
    height: base.height,
    label: base.label,
    showSize: base.showSize,
    guides: base.guides,
    background: base.background,
    foreground: base.foreground,
    format: base.format,
    outputName: base.outputName,
  }
}

describe("placeholder-image", () => {
  it("declares the no-input generator and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: [],
      mimes: [],
      extensions: [],
      multiple: false,
      min: 0,
      max: 0,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.width).toMatchObject({ default: 1200, min: 16, max: 6000 })
    expect(meta.fields.format).toMatchObject({ default: "png" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["placeholder-image", "Placeholder Image Generator", "images"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["developer", "design"])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({
      width: 1200,
      height: 630,
      label: "Placeholder",
      showSize: true,
      guides: true,
      background: "#E8E0D0",
      foreground: "#211D17",
      format: "png",
      outputName: "placeholder.png",
    })
  })

  it("builds escaped SVG with dimensions and guides", () => {
    const svg = placeholderSvg({
      ...svgValues(),
      label: "Hero <image> & “quotes”",
      width: 1200,
      height: 630,
    })
    expect(svg).toContain('width="1200" height="630"')
    expect(svg).toContain("Hero &lt;image&gt; &amp; “quotes”")
    expect(svg).toContain("1200 × 630")
    expect(svg).toContain("<line")
    expect(svg).not.toContain("<script")
  })

  it("sizes the label and applies the chosen extension", () => {
    expect(labelSize(1200, 630)).toBe(63)
    expect(labelSize(20, 20)).toBe(12)
    expect(outputNameForFormat("hero", "png")).toBe("hero.png")
    expect(outputNameForFormat("hero.jpg", "svg")).toBe("hero.svg")
    expect(outputNameForFormat("  ", "png")).toBe("placeholder.png")
  })

  it("runs the SVG path and returns a file block", async () => {
    const result = await definition.run(
      { files: [], values: values({ format: "svg" }), presetSlug: "placeholder-image" },
      context(),
    )
    expect(result.blocks[0]).toMatchObject({ kind: "file", mime: "image/svg+xml" })
    expect(result.primaryText).toContain("1200 × 630 SVG placeholder placeholder.svg")
  })
})
