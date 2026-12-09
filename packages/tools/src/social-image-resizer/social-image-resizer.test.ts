import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { fitRect, targetSize } from "./sizes.ts"

describe("social-image-resizer", () => {
  it("declares a multi-image job with a sample and a multi-image output", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Resize")
    expect(meta.accepts).toMatchObject({ tokens: ["image", "svg"], multiple: true, min: 1 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.presets[0]?.slug).toBe("social-image-resizer")
  })

  it("maps each platform to its feed size", () => {
    expect(targetSize("instagram-square", 0, 0)).toEqual({
      width: 1080,
      height: 1080,
      label: "Instagram square",
    })
    expect(targetSize("instagram-portrait", 0, 0)).toMatchObject({ width: 1080, height: 1350 })
    expect(targetSize("instagram-story", 0, 0)).toMatchObject({ width: 1080, height: 1920 })
    expect(targetSize("x-post", 0, 0)).toMatchObject({ width: 1600, height: 900 })
    expect(targetSize("linkedin-post", 0, 0)).toMatchObject({ width: 1200, height: 627 })
    expect(targetSize("facebook-cover", 0, 0)).toMatchObject({ width: 820, height: 312 })
  })

  it("accepts a custom size and rejects an unknown platform", () => {
    expect(targetSize("custom", 123.4, 456.7)).toEqual({
      width: 123,
      height: 457,
      label: "Custom",
    })
    expect(() => targetSize("mystery", 100, 100)).toThrow(/supported/u)
  })

  it("fits a landscape photo by covering or containing the frame", () => {
    expect(fitRect(800, 400, 1080, 1080, "cover")).toEqual({
      x: -540,
      y: 0,
      width: 2160,
      height: 1080,
    })
    expect(fitRect(800, 400, 1080, 1080, "contain")).toEqual({
      x: 0,
      y: 270,
      width: 1080,
      height: 540,
    })
  })

  it("ships the social preset with complete copy and safe defaults", () => {
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      name: "Social Image Resizer",
      category: "social",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.fields.platform).toMatchObject({ type: "choice", default: "instagram-square" })
    expect(meta.fields.width).toMatchObject({
      type: "number",
      default: 1080,
      visibleWhen: { field: "platform", is: ["custom"] },
    })
  })
})
