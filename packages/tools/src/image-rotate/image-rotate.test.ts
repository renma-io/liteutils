import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { normalizedAngle, rotatedDimensions, rotationSuffix } from "./index.ts"
import { meta } from "./meta.ts"

type RotateValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<RotateValues> = {}): RotateValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-rotate", () => {
  it("declares the standalone legacy rotate fields and one-file port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.angle).toMatchObject({ default: 90, min: -360, max: 360, step: 1 })
    expect(meta.fields.flipHorizontal).toMatchObject({ default: false })
    expect(meta.fields.flipVertical).toMatchObject({ default: false })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Rotate")
    expect(meta.presets[0]).toMatchObject({
      slug: "image-rotate",
      name: "Image Rotator",
      category: "images",
    })
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ angle: 90, flipHorizontal: false, flipVertical: false })
    expect(values({ angle: -45, flipHorizontal: true, flipVertical: true })).toEqual({
      angle: -45,
      flipHorizontal: true,
      flipVertical: true,
    })
  })

  it("computes the rotated bounding box and normalized label", () => {
    expect(rotatedDimensions(640, 420, 90)).toEqual({ width: 420, height: 640 })
    expect(rotatedDimensions(640, 420, -90)).toEqual({ width: 420, height: 640 })
    expect(rotatedDimensions(640, 420, 180)).toEqual({ width: 640, height: 420 })
    expect(rotatedDimensions(640, 420, 0)).toEqual({ width: 640, height: 420 })
    expect(rotatedDimensions(640, 420, 45)).toEqual({ width: 750, height: 750 })
    expect(normalizedAngle(-90)).toBe(270)
    expect(normalizedAngle(450)).toBe(90)
    expect(normalizedAngle(360)).toBe(0)
  })

  it("keeps the frozen output suffix and flip order", () => {
    expect(rotationSuffix(90, false, false)).toBe("-rot90")
    expect(rotationSuffix(-90, true, false)).toBe("-rot270-flipx")
    expect(rotationSuffix(0, true, true)).toBe("-rot0-flipx-flipy")
  })

  it("maps every legacy option, including string booleans and bad numbers", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-rotate must map legacy options")
    expect(legacy({}, "image-rotate")).toEqual({
      angle: 90,
      flipHorizontal: false,
      flipVertical: false,
    })
    expect(
      legacy({ angle: "-45", flipHorizontal: "true", flipVertical: "on" }, "image-rotate"),
    ).toEqual({ angle: -45, flipHorizontal: true, flipVertical: true })
    expect(
      legacy({ angle: "spin", flipHorizontal: "false", flipVertical: "0" }, "image-rotate"),
    ).toEqual({ angle: 90, flipHorizontal: false, flipVertical: false })
    expect(legacy({ angle: "-999" }, "image-rotate")).toMatchObject({ angle: -360 })
    expect(legacy({ angle: "999" }, "image-rotate")).toMatchObject({ angle: 360 })
  })
})
