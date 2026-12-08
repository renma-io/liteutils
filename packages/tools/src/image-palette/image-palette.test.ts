import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { hslOf, paletteCss, paletteFromPixels } from "./index.ts"
import { meta } from "./meta.ts"

type PaletteValues = ValuesOf<typeof meta.fields>

const pixels = (...values: ReadonlyArray<number>): Uint8ClampedArray =>
  Uint8ClampedArray.from(values)

const values = (overrides: Partial<PaletteValues> = {}): PaletteValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-palette", () => {
  it("declares the legacy palette fields and a CSS text port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "css" })
    expect(meta.fields.colors).toMatchObject({ default: 6, min: 2, max: 6, step: 1 })
    expect(meta.fields.include).toMatchObject({ type: "choice", default: "css" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Pull palette")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["image-palette", "Palette from Image", "images"],
      ["color-extractor", "Color Extractor", "images"],
    ])
    expect(meta.presets[0]).toMatchObject({
      slug: "image-palette",
      name: "Palette from Image",
      category: "images",
      alsoIn: ["design"],
    })
    expect(meta.presets[1]).toMatchObject({
      alsoIn: ["design"],
      defaults: { colors: 6, include: "table" },
    })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("decodes every preset's defaults", () => {
    expect(values()).toEqual({ colors: 6, include: "css" })
    expect(values({ colors: 2 })).toEqual({ colors: 2, include: "css" })
    expect(values(meta.presets[1]?.defaults)).toEqual({ colors: 6, include: "table" })
  })

  it("counts colors by area and emits CSS-ready swatches", () => {
    const red = [255, 0, 0, 255] as const
    const blue = [0, 0, 255, 255] as const
    const palette = paletteFromPixels(pixels(...red, ...red, ...blue), 2)
    expect(palette.total).toBe(3)
    expect(palette.swatches).toHaveLength(2)
    expect(palette.swatches[0]).toMatchObject({
      hex: "#FF0000",
      rgb: "rgb(255, 0, 0)",
      hsl: "hsl(0, 100%, 50%)",
      count: 2,
      variable: "--palette-1",
    })
    expect(palette.swatches[0]?.share).toBeCloseTo(66.67, 2)
    expect(palette.swatches[1]).toMatchObject({
      hex: "#0000FF",
      rgb: "rgb(0, 0, 255)",
      hsl: "hsl(240, 100%, 50%)",
      count: 1,
      variable: "--palette-2",
    })
    expect(paletteCss(palette.swatches)).toBe(
      ":root {\n  --palette-1: #FF0000;\n  --palette-2: #0000FF;\n}",
    )
  })

  it("converts swatches to the HSL values shown in the extractor table", () => {
    expect(hslOf(255, 255, 255)).toBe("hsl(0, 0%, 100%)")
    expect(hslOf(0, 0, 0)).toBe("hsl(0, 0%, 0%)")
    expect(hslOf(0, 128, 0)).toBe("hsl(120, 100%, 25%)")
    expect(hslOf(42, 157, 143)).toBe("hsl(173, 58%, 39%)")
  })

  it("ignores transparent pixels and merges near-identical buckets", () => {
    const palette = paletteFromPixels(pixels(250, 10, 10, 255, 248, 12, 12, 255, 0, 0, 0, 0), 6)
    expect(palette.total).toBe(2)
    expect(palette.swatches).toHaveLength(1)
    expect(palette.swatches[0]?.hex).toBe("#F90B0B")

    expect(paletteFromPixels(pixels(255, 0, 0, 0), 6)).toEqual({ swatches: [], total: 0 })
  })

  it("maps every legacy option and clamps to 2–6", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-palette must map legacy options")
    expect(legacy({}, "image-palette")).toEqual({ colors: 6, include: "css" })
    expect(legacy({ colors: "3" }, "image-palette")).toEqual({ colors: 3, include: "css" })
    expect(legacy({ colors: "1" }, "image-palette")).toEqual({ colors: 2, include: "css" })
    expect(legacy({ colors: "99" }, "image-palette")).toEqual({ colors: 6, include: "css" })
    expect(legacy({ colors: "wide" }, "image-palette")).toEqual({ colors: 6, include: "css" })
    expect(legacy({ include: "table" }, "color-extractor")).toEqual({ colors: 6, include: "table" })
  })
})
