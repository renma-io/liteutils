import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { watermarkFontSize, watermarkInk, watermarkPosition } from "./index.ts"
import { meta } from "./meta.ts"

type WatermarkValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<WatermarkValues> = {}): WatermarkValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-watermark", () => {
  it("declares the legacy watermark fields and one-file image port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.text).toMatchObject({ default: "© Liteutils" })
    expect(meta.fields.opacity).toMatchObject({ default: 40, min: 5, max: 100 })
    expect(meta.fields.corner).toMatchObject({ default: "bottom-right" })
    expect(meta.fields.size).toMatchObject({ default: 5, min: 2, max: 15 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Stamp")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-watermark",
      name: "Image Watermark",
      category: "images",
    })
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({
      text: "© Liteutils",
      opacity: 40,
      corner: "bottom-right",
      size: 5,
    })
    expect(values({ text: "DRAFT", opacity: 10, corner: "center", size: 12 })).toEqual({
      text: "DRAFT",
      opacity: 10,
      corner: "center",
      size: 12,
    })
  })

  it("fits the font and places each corner like the frozen page", () => {
    expect(watermarkFontSize(420, 5)).toBe(21)
    expect(watermarkFontSize(100, 2)).toBe(12)
    expect(watermarkFontSize(1000, 15)).toBe(150)
    expect(watermarkFontSize(1000, 0)).toBe(12)
    const base = { width: 640, height: 420, textWidth: 100, textHeight: 20, padding: 16 }
    expect(watermarkPosition({ ...base, corner: "bottom-right" })).toEqual({ x: 524, y: 384 })
    expect(watermarkPosition({ ...base, corner: "bottom-left" })).toEqual({ x: 16, y: 384 })
    expect(watermarkPosition({ ...base, corner: "top-right" })).toEqual({ x: 524, y: 16 })
    expect(watermarkPosition({ ...base, corner: "top-left" })).toEqual({ x: 16, y: 16 })
    expect(watermarkPosition({ ...base, corner: "center" })).toEqual({ x: 270, y: 200 })
  })

  it("picks ink from the sampled luminance", () => {
    expect(watermarkInk({ r: 255, g: 255, b: 255 })).toBe("#211D17")
    expect(watermarkInk({ r: 0, g: 0, b: 0 })).toBe("#F4F0E8")
  })

  it("maps every legacy option and clamps to the old field ranges", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-watermark must map legacy options")
    expect(legacy({}, "image-watermark")).toEqual({
      text: "© Liteutils",
      opacity: 40,
      corner: "bottom-right",
      size: 5,
    })
    expect(
      legacy({ text: "DRAFT", opacity: "70", corner: "top-left", size: "12" }, "image-watermark"),
    ).toEqual({ text: "DRAFT", opacity: 70, corner: "top-left", size: 12 })
    expect(
      legacy({ text: "", opacity: "0", corner: "somewhere", size: "99" }, "image-watermark"),
    ).toEqual({ text: "", opacity: 5, corner: "bottom-right", size: 15 })
    expect(legacy({ opacity: "wide", size: "tight" }, "image-watermark")).toMatchObject({
      opacity: 40,
      size: 5,
    })
  })
})
