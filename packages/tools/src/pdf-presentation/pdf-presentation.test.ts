import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"

describe("pdf-presentation", () => {
  it("declares a display-only workspace with no batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(Object.hasOwn(meta, "produces")).toBe(false)
    expect(definition.batch).toBeUndefined()
    expect(typeof definition.component).toBe("function")
    expect(meta.sample).toBe("pdf")
  })

  it("ships the inventory preset with complete copy", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-presentation", "PDF Presentation Mode", "pdf"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
    expect(preset?.defaults).toEqual({ startPage: 1, background: "dark", showPageNumber: true })
  })

  it("keeps the page and backdrop controls typed", () => {
    expect(meta.fields.startPage).toMatchObject({ type: "number", default: 1, min: 1 })
    expect(meta.fields.background).toMatchObject({
      type: "choice",
      default: "dark",
      options: [
        { value: "dark", label: "Dark room" },
        { value: "light", label: "Light room" },
      ],
    })
    expect(meta.fields.showPageNumber).toMatchObject({ type: "toggle", default: true })
  })
})
