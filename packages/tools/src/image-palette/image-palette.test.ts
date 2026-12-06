import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { paletteCss, paletteFromPixels } from "./index.ts"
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
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Pull palette")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-palette",
      name: "Palette from Image",
      category: "images",
      alsoIn: ["design"],
    })
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ colors: 6 })
    expect(values({ colors: 2 })).toEqual({ colors: 2 })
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
      count: 2,
      variable: "--palette-1",
    })
    expect(palette.swatches[0]?.share).toBeCloseTo(66.67, 2)
    expect(palette.swatches[1]).toMatchObject({
      hex: "#0000FF",
      rgb: "rgb(0, 0, 255)",
      count: 1,
      variable: "--palette-2",
    })
    expect(paletteCss(palette.swatches)).toBe(
      ":root {\n  --palette-1: #FF0000;\n  --palette-2: #0000FF;\n}",
    )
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
    expect(legacy({}, "image-palette")).toEqual({ colors: 6 })
    expect(legacy({ colors: "3" }, "image-palette")).toEqual({ colors: 3 })
    expect(legacy({ colors: "1" }, "image-palette")).toEqual({ colors: 2 })
    expect(legacy({ colors: "99" }, "image-palette")).toEqual({ colors: 6 })
    expect(legacy({ colors: "wide" }, "image-palette")).toEqual({ colors: 6 })
  })
})
