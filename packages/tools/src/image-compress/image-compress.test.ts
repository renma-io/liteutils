import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { compressionChangeLabel, compressionQuality, optimizedSize } from "./index.ts"
import { meta } from "./meta.ts"

type CompressValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<CompressValues> = {}): CompressValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-compress", () => {
  it("declares the legacy compress fields and one-file image port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.format).toMatchObject({ default: "webp" })
    expect(meta.fields.quality).toMatchObject({ default: 75, min: 10, max: 100, step: 1 })
    expect(meta.fields.maxSide).toMatchObject({ default: 0, min: 0, max: 12_000, step: 1 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Compress")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["image-compress", "Image Compressor", "images"],
      ["image-optimizer", "Image Optimizer", "images"],
    ])
    expect(meta.presets[1]).toMatchObject({
      defaults: { format: "webp", quality: 80, maxSide: 2560 },
      locked: { format: "webp" },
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
    expect(values()).toEqual({ format: "webp", quality: 75, maxSide: 0 })
    expect(values({ format: "png", quality: 10 })).toEqual({
      format: "png",
      quality: 10,
      maxSide: 0,
    })
    expect(values(meta.presets[1]?.defaults)).toEqual({
      format: "webp",
      quality: 80,
      maxSide: 2560,
    })
  })

  it("caps the longest side without changing the aspect ratio", () => {
    expect(optimizedSize(4000, 2000, 2560)).toEqual({ width: 2560, height: 1280 })
    expect(optimizedSize(2000, 4000, 2560)).toEqual({ width: 1280, height: 2560 })
    expect(optimizedSize(640, 420, 2560)).toEqual({ width: 640, height: 420 })
    expect(optimizedSize(640, 420, 0)).toEqual({ width: 640, height: 420 })
    expect(optimizedSize(1, 1, 10)).toEqual({ width: 1, height: 1 })
  })

  it("writes the frozen before/after wording", () => {
    expect(compressionChangeLabel(1000, 400)).toBe("60% smaller")
    expect(compressionChangeLabel(1000, 1250)).toBe("25% larger")
    expect(compressionChangeLabel(1000, 1000)).toBe("about the same size")
    expect(compressionChangeLabel(1000, 999)).toBe("0% smaller")
    expect(compressionChangeLabel(0, 0)).toBe("about the same size")
    expect(compressionQuality(75)).toBe(0.75)
    expect(compressionQuality(1)).toBe(0.01)
    expect(compressionQuality(1000)).toBe(1)
  })

  it("maps every legacy option and clamps to the old slider range", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-compress must map legacy options")
    expect(legacy({}, "image-compress")).toEqual({
      format: "webp",
      quality: 75,
      maxSide: 0,
    })
    expect(legacy({ format: "jpg", quality: "42" }, "image-compress")).toEqual({
      format: "jpeg",
      quality: 42,
      maxSide: 0,
    })
    expect(legacy({ format: "bogus", quality: "2" }, "image-compress")).toEqual({
      format: "webp",
      quality: 10,
      maxSide: 0,
    })
    expect(legacy({ quality: "900" }, "image-compress")).toMatchObject({ quality: 100 })
    expect(legacy({ quality: "tight" }, "image-compress")).toMatchObject({ quality: 75 })
    expect(legacy({ maxSide: "99999" }, "image-compress")).toMatchObject({ maxSide: 12_000 })
    expect(legacy({ maxSide: "-4" }, "image-compress")).toMatchObject({ maxSide: 0 })
  })
})
