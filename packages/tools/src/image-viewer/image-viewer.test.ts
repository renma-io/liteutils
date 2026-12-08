import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"

type ViewerValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ViewerValues> = {}): ViewerValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-viewer", () => {
  it("declares a display-only workspace with no batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(definition.batch).toBeUndefined()
    expect(meta.accepts).toMatchObject({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      multiple: true,
      min: 1,
      max: 50,
    })
    expect("produces" in meta).toBe(false)
    expect(meta.fields.startZoom).toMatchObject({ default: 100, min: 25, max: 400, step: 25 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["image-viewer", "Image Viewer", "images"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the starting zoom default and bounds", () => {
    expect(values()).toEqual({ startZoom: 100 })
    const outOfRange = decodeValues(meta.fields, { startZoom: 700 })
    expect(outOfRange.issues).toHaveLength(1)
    expect(outOfRange.issues[0]?.field).toBe("startZoom")
  })
})
