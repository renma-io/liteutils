import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, {
  liftBackgroundPixels,
  removeKeyedPixels,
  trimTransparentBounds,
} from "./index.ts"
import { meta } from "./meta.ts"

type BackgroundValues = ValuesOf<typeof meta.fields>

const pixels = (...values: ReadonlyArray<number>): Uint8ClampedArray =>
  Uint8ClampedArray.from(values)

const values = (overrides: Partial<BackgroundValues> = {}): BackgroundValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("remove-background", () => {
  it("declares the legacy tolerance field and one-image PNG port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.tolerance).toMatchObject({ default: 24, min: 0, max: 100, step: 1 })
    expect(meta.fields.mode).toMatchObject({ default: "flood" })
    expect(meta.fields.color).toMatchObject({ default: "#00FF00" })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Lift background")
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["remove-background", "Remove Solid Background", "images", []],
      ["green-screen-remover", "Green Screen Remover", "images", []],
      ["remove-white-background", "Remove White Background", "images", []],
      ["signature-extractor", "Signature Extractor", "images", ["business"]],
    ])
    expect(meta.presets.find((preset) => preset.slug === "green-screen-remover")?.locked).toEqual({
      mode: "chroma",
    })
    expect(
      meta.presets.find((preset) => preset.slug === "remove-white-background")?.locked,
    ).toEqual({
      mode: "global",
    })
    expect(meta.presets.find((preset) => preset.slug === "signature-extractor")?.locked).toEqual({
      mode: "global",
    })
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ mode: "flood", color: "#00FF00", tolerance: 24, trim: false })
    expect(values({ mode: "global", color: "#FFFFFF", tolerance: 0, trim: true })).toEqual({
      mode: "global",
      color: "#FFFFFF",
      tolerance: 0,
      trim: true,
    })
  })

  it("floods from the corners and keeps the subject opaque", () => {
    const data = pixels(
      0,
      0,
      255,
      255,
      0,
      0,
      255,
      255,
      0,
      0,
      255,
      255,
      0,
      0,
      255,
      255,
      255,
      0,
      0,
      255,
      0,
      0,
      255,
      255,
      0,
      0,
      255,
      255,
      0,
      0,
      255,
      255,
      0,
      0,
      255,
      255,
    )
    expect(liftBackgroundPixels(data, 3, 3, 0)).toBe(8)
    expect(data[16 + 3]).toBe(255)
    expect(data[3]).toBe(0)
    expect(data[3 + 4 * 8]).toBe(0)
  })

  it("removes a fully matching background and fades a boundary pixel", () => {
    const solid = pixels(10, 20, 30, 255, 10, 20, 30, 255, 10, 20, 30, 255, 10, 20, 30, 255)
    expect(liftBackgroundPixels(solid, 2, 2, 0)).toBe(4)
    expect(solid.filter((_, index) => index % 4 === 3)).toEqual(
      Uint8ClampedArray.from([0, 0, 0, 0]),
    )

    const edge = pixels(0, 0, 0, 255, 30, 30, 30, 255, 0, 0, 0, 255)
    expect(liftBackgroundPixels(edge, 3, 1, 10)).toBe(2)
    expect(edge[3]).toBe(0)
    expect(edge[7]).toBe(170)
    expect(edge[11]).toBe(0)
  })

  it("handles an empty canvas and clamps the tolerance", () => {
    expect(liftBackgroundPixels(new Uint8ClampedArray(), 0, 0, 24)).toBe(0)
    const data = pixels(0, 0, 0, 255, 255, 255, 255, 255)
    expect(liftBackgroundPixels(data, 2, 1, 999)).toBe(2)
    expect(data.filter((_, index) => index % 4 === 3)).toEqual(Uint8ClampedArray.from([0, 0]))
  })

  it("removes matching colours everywhere and ignores chroma-only differences", () => {
    const global = pixels(255, 255, 255, 255, 0, 0, 0, 255, 250, 250, 250, 255)
    expect(removeKeyedPixels(global, 3, 1, { r: 255, g: 255, b: 255 }, 0, false)).toBe(1)
    expect(Array.from(global.filter((_, index) => index % 4 === 3))).toEqual([0, 255, 255])
    expect(removeKeyedPixels(global, 3, 1, { r: 255, g: 255, b: 255 }, 10, false)).toBe(2)

    const green = pixels(0, 255, 0, 255, 0, 128, 0, 255, 128, 128, 128, 255)
    expect(removeKeyedPixels(green, 3, 1, { r: 0, g: 255, b: 0 }, 40, true)).toBe(2)
    expect(Array.from(green.filter((_, index) => index % 4 === 3))).toEqual([0, 0, 255])
  })

  it("finds the tight non-transparent bounds", () => {
    const data = pixels(
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      255,
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      0,
      1,
      2,
      3,
      128,
    )
    expect(trimTransparentBounds(data, 3, 3)).toEqual({ x: 1, y: 1, width: 2, height: 2 })
    expect(trimTransparentBounds(pixels(1, 2, 3, 0), 1, 1)).toBeUndefined()
    expect(trimTransparentBounds(new Uint8ClampedArray(), 0, 0)).toBeUndefined()
  })

  it("maps every legacy option and clamps to 0–100", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("remove-background must map legacy options")
    expect(legacy({}, "remove-background")).toEqual({
      mode: "flood",
      color: "#00FF00",
      tolerance: 24,
      trim: false,
    })
    expect(legacy({ tolerance: "42" }, "remove-background")).toEqual({
      mode: "flood",
      color: "#00FF00",
      tolerance: 42,
      trim: false,
    })
    expect(legacy({ tolerance: "-5" }, "remove-background")).toMatchObject({ tolerance: 0 })
    expect(legacy({ tolerance: "999" }, "remove-background")).toMatchObject({ tolerance: 100 })
    expect(legacy({ tolerance: "wide" }, "remove-background")).toMatchObject({ tolerance: 24 })
  })
})
