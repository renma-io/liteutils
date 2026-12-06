import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { resizedDimensions } from "./index.ts"
import { meta } from "./meta.ts"

type ResizeValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ResizeValues> = {}): ResizeValues => ({
  mode: "pixels",
  width: 800,
  height: 600,
  percent: 50,
  lockAspect: true,
  ...overrides,
})

describe("image-resize", () => {
  it("declares a chainable job that accepts every legacy image type", () => {
    expect(definition.meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.presets[0]?.slug).toBe("image-resize")
  })

  it("decodes the preset defaults", () => {
    const decoded = decodeValues(meta.fields, {
      mode: "pixels",
      width: 800,
      height: 600,
      percent: 50,
      lockAspect: true,
    })
    expect(decoded.issues).toEqual([])
    expect(decoded.values).toEqual(values())
  })

  it("scales pixels with the ratio locked or free", () => {
    expect(resizedDimensions(4000, 3000, values({ width: 1600 }))).toEqual({
      width: 1600,
      height: 1200,
    })
    expect(
      resizedDimensions(4000, 3000, values({ width: 1600, height: 900, lockAspect: false })),
    ).toEqual({ width: 1600, height: 900 })
  })

  it("scales percentages with the ratio locked or free", () => {
    expect(resizedDimensions(1200, 800, values({ mode: "percent", percent: 25 }))).toEqual({
      width: 300,
      height: 200,
    })
    expect(
      resizedDimensions(1200, 800, values({ mode: "percent", percent: 25, lockAspect: false })),
    ).toEqual({ width: 300, height: 200 })
    expect(
      resizedDimensions(1200, 800, values({ mode: "percent", percent: 50, lockAspect: false })),
    ).toEqual({ width: 600, height: 400 })
  })

  it("rejects an output that the browser canvas cannot hold", () => {
    expect(() => resizedDimensions(4000, 3000, values({ width: 20_000 }))).toThrow(
      /canvas stays comfortable/,
    )
    expect(() => resizedDimensions(4000, 3000, values({ width: 0 }))).toThrow(/at least 1/iu)
  })

  it("maps every legacy option, including string booleans and bad numbers", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-resize must map legacy options")
    expect(
      legacy(
        {
          mode: "percent",
          width: "1280",
          height: "720",
          percent: "37.5",
          lockAspect: "false",
        },
        "image-resize",
      ),
    ).toEqual({ mode: "percent", width: 1280, height: 720, percent: 37.5, lockAspect: false })
    expect(
      legacy(
        { mode: "crop", width: "wide", height: "", percent: "0.5", lockAspect: "on" },
        "image-resize",
      ),
    ).toEqual({ mode: "pixels", width: 800, height: 600, percent: 0.5, lockAspect: true })
  })
})
