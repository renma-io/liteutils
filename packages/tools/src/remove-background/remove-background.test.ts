import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { liftBackgroundPixels } from "./index.ts"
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
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Lift background")
    expect(meta.presets[0]).toMatchObject({
      slug: "remove-background",
      name: "Remove Solid Background",
      category: "images",
    })
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ tolerance: 24 })
    expect(values({ tolerance: 0 })).toEqual({ tolerance: 0 })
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
    expect(solid.filter((_, index) => index % 4 === 3)).toEqual(Uint8ClampedArray.from([0, 0, 0, 0]))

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

  it("maps every legacy option and clamps to 0–100", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("remove-background must map legacy options")
    expect(legacy({}, "remove-background")).toEqual({ tolerance: 24 })
    expect(legacy({ tolerance: "42" }, "remove-background")).toEqual({ tolerance: 42 })
    expect(legacy({ tolerance: "-5" }, "remove-background")).toEqual({ tolerance: 0 })
    expect(legacy({ tolerance: "999" }, "remove-background")).toEqual({ tolerance: 100 })
    expect(legacy({ tolerance: "wide" }, "remove-background")).toEqual({ tolerance: 24 })
  })
})
