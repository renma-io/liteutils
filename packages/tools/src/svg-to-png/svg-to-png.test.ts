import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { svgOutputName, svgTargetSize } from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/fileFixtures.ts"

type SvgValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SvgValues> = {}): SvgValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("svg-to-png", () => {
  it("declares the frozen studio fields and main-thread job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.width).toMatchObject({ type: "number", default: 512, min: 1, max: 8192 })
    expect(meta.fields.height).toMatchObject({ type: "number", default: 512, min: 0, max: 8192 })
    expect(meta.fields.transparent).toMatchObject({ type: "toggle", default: true })
    expect(meta.accepts).toEqual({
      tokens: ["svg"],
      mimes: ["image/svg+xml", "text/plain", "text/xml"],
      extensions: [".svg"],
      multiple: false,
      min: 0,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
  })

  it("keeps the aspect ratio when one side is zero", () => {
    expect(svgTargetSize({ width: 100, height: 50 }, 200, 0)).toEqual({
      width: 200,
      height: 100,
    })
    expect(svgTargetSize({ width: 100, height: 50 }, 0, 50)).toEqual({
      width: 100,
      height: 50,
    })
    expect(svgTargetSize({ width: 100, height: 50 }, 0, 0)).toEqual({
      width: 100,
      height: 50,
    })
  })

  it("clamps the output to 1–8192 px", () => {
    expect(svgTargetSize({ width: 100, height: 50 }, 99_999, 1)).toEqual({
      width: 8192,
      height: 1,
    })
    expect(svgTargetSize({ width: 100, height: 50 }, -1, -1)).toEqual({
      width: 100,
      height: 50,
    })
  })

  it("names doubled output @2x and other sizes with dimensions", () => {
    const intrinsic = { width: 256, height: 256 }
    expect(svgOutputName("logo.svg", { width: 512, height: 512 }, intrinsic)).toBe(
      "logo@2x.png",
    )
    expect(svgOutputName("logo.svg", { width: 300, height: 300 }, intrinsic)).toBe(
      "logo-300x300.png",
    )
  })

  it("rejects an empty source before touching the canvas", async () => {
    await expect(
      definition.run(
        { files: [], values: values({ text: "" }), presetSlug: "svg-to-png" },
        context(),
      ),
    ).rejects.toThrow(/does not look like SVG/u)
  })

  it("maps the legacy size and background options", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("svg-to-png has no legacyOptions")
    expect(legacy({}, "svg-to-png")).toEqual({
      width: 512,
      height: 512,
      background: "#FFFFFF",
      transparent: true,
    })
    expect(
      legacy(
        {
          width: "1024",
          height: "0",
          background: "#000000",
          transparent: "false",
        },
        "svg-to-png",
      ),
    ).toEqual({
      width: 1024,
      height: 0,
      background: "#000000",
      transparent: false,
    })
    expect(legacy({ width: "20000", height: "-5" }, "svg-to-png")).toMatchObject({
      width: 8192,
      height: 0,
    })
  })
})
