import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { comparePixels, comparisonSuffix } from "./index.ts"
import { meta } from "./meta.ts"

type CompareValues = ValuesOf<typeof meta.fields>

const pixels = (...values: ReadonlyArray<number>): Uint8ClampedArray =>
  Uint8ClampedArray.from(values)

const values = (overrides: Partial<CompareValues> = {}): CompareValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-compare", () => {
  it("declares the legacy compare fields and two-image port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: true,
      min: 1,
      max: 2,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.mode).toMatchObject({ default: "side-by-side" })
    expect(meta.fields.gap).toMatchObject({ default: 16, min: 0, max: 64, step: 1 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Compare")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-compare",
      name: "Image Compare",
      category: "images",
    })
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ mode: "side-by-side", gap: 16 })
    expect(values({ mode: "difference", gap: 0 })).toEqual({ mode: "difference", gap: 0 })
  })

  it("keeps the frozen pixel measurement and amplified difference buffer", () => {
    const first = pixels(0, 0, 0, 255, 255, 255, 255, 255)
    const second = pixels(0, 0, 0, 255, 0, 0, 0, 255)
    const result = comparePixels(first, second)
    expect(result.mean).toBe(127.5)
    expect(result.maxDifference).toBe(255)
    expect(result.changed).toBe(1)
    expect(result.changedPercent).toBe(50)
    expect([...result.difference]).toEqual([0, 0, 0, 255, 255, 255, 255, 255])
  })

  it("handles identical, missing and empty pixels", () => {
    const first = pixels(10, 20, 30, 255, 40, 50, 60, 255)
    const identical = comparePixels(first, pixels(10, 20, 30, 255, 40, 50, 60, 255))
    expect(identical).toMatchObject({ mean: 0, maxDifference: 0, changed: 0, changedPercent: 0 })
    expect([...identical.difference]).toEqual([0, 0, 0, 255, 0, 0, 0, 255])

    const shorter = comparePixels(first, pixels(10, 20, 30, 255))
    expect(shorter.maxDifference).toBe(60)
    expect(shorter.changed).toBe(1)

    expect(comparePixels(new Uint8ClampedArray(), new Uint8ClampedArray())).toMatchObject({
      mean: 0,
      maxDifference: 0,
      changed: 0,
      changedPercent: 0,
    })
  })

  it("keeps the output suffix and maps legacy options", () => {
    expect(comparisonSuffix("difference")).toBe("-difference")
    expect(comparisonSuffix("side-by-side")).toBe("-side-by-side")
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-compare must map legacy options")
    expect(legacy({}, "image-compare")).toEqual({ mode: "side-by-side", gap: 16 })
    expect(legacy({ mode: "difference", gap: "0" }, "image-compare")).toEqual({
      mode: "difference",
      gap: 0,
    })
    expect(legacy({ mode: "blend", gap: "99" }, "image-compare")).toEqual({
      mode: "side-by-side",
      gap: 64,
    })
    expect(legacy({ gap: "wide" }, "image-compare")).toMatchObject({ gap: 16 })
  })
})
