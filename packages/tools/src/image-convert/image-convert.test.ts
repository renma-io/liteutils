import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { conversionName, qualityFraction } from "./index.ts"
import { meta } from "./meta.ts"

type ConvertValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ConvertValues> = {}): ConvertValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-convert", () => {
  it("declares the legacy convert fields and one-file image port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.format).toMatchObject({ default: "webp" })
    expect(meta.fields.quality).toMatchObject({ default: 90, min: 1, max: 100, step: 1 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Convert")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-convert",
      name: "Image Converter",
      category: "images",
      featured: true,
    })
  })

  it("decodes the preset defaults and keeps the old slider range", () => {
    expect(values()).toEqual({ format: "webp", quality: 90 })
    expect(values({ format: "avif", quality: 55 })).toEqual({ format: "avif", quality: 55 })
  })

  it("computes the canvas quality fraction and output name", () => {
    expect(qualityFraction(90)).toBe(0.9)
    expect(qualityFraction(1)).toBe(0.01)
    expect(qualityFraction(200)).toBe(1)
    expect(qualityFraction(0)).toBe(0.01)
    expect(conversionName("photo.png", "webp")).toBe("photo.webp")
    expect(conversionName("archive.tar.png", "avif")).toBe("archive.tar.avif")
  })

  it("maps every legacy option, including the frozen invalid-format fallback", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-convert must map legacy options")
    expect(legacy({}, "image-convert")).toEqual({ format: "webp", quality: 90 })
    expect(legacy({ format: "jpg", quality: "35" }, "image-convert")).toEqual({
      format: "jpeg",
      quality: 35,
    })
    expect(legacy({ format: "bogus", quality: "0" }, "image-convert")).toEqual({
      format: "png",
      quality: 1,
    })
    expect(legacy({ quality: "1000" }, "image-convert")).toMatchObject({ quality: 100 })
    expect(legacy({ quality: "wide" }, "image-convert")).toMatchObject({ quality: 90 })
  })
})
