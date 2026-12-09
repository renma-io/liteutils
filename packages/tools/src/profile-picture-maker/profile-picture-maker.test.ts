import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { drawRect } from "./geometry.ts"

describe("profile-picture-maker", () => {
  it("declares a one-image job with a sample and a single image output", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Make")
    expect(meta.accepts).toMatchObject({ tokens: ["image", "svg"], multiple: false, min: 1 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("profile-picture-maker")
  })

  it("fits a landscape photo by covering or containing the square", () => {
    expect(drawRect(800, 400, 512, "cover")).toEqual({
      x: -256,
      y: 0,
      width: 1024,
      height: 512,
    })
    expect(drawRect(800, 400, 512, "contain")).toEqual({
      x: 0,
      y: 128,
      width: 512,
      height: 256,
    })
  })

  it("centres a portrait photo in both fit modes", () => {
    expect(drawRect(400, 800, 512, "cover")).toEqual({
      x: 0,
      y: -256,
      width: 512,
      height: 1024,
    })
    expect(drawRect(400, 800, 512, "contain")).toEqual({
      x: 128,
      y: 0,
      width: 256,
      height: 512,
    })
    expect(drawRect(512, 512, 512, "cover")).toEqual({
      x: 0,
      y: 0,
      width: 512,
      height: 512,
    })
  })

  it("rejects a zero image or output size", () => {
    expect(() => drawRect(0, 100, 512, "cover")).toThrow(/positive/u)
    expect(() => drawRect(100, 100, 0, "cover")).toThrow(/positive/u)
  })

  it("ships the social preset with complete copy and safe defaults", () => {
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      name: "Profile Picture Maker",
      category: "social",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.fields.shape).toMatchObject({ type: "choice", default: "circle" })
    expect(meta.fields.size).toMatchObject({ type: "number", default: 512, min: 64, max: 2048 })
    expect(meta.fields.cornerRadius).toMatchObject({
      visibleWhen: { field: "shape", is: ["rounded"] },
    })
  })
})
