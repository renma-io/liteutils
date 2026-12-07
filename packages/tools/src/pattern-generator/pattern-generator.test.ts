import { describe, expect, it } from "vitest"
import { meta } from "./meta.ts"
import { mixColor, parseColor, renderTexture, type PatternInput } from "./texture.ts"

const base: PatternInput = {
  kind: "background",
  shape: "dots",
  width: 96,
  height: 64,
  color1: "#F4F0E8",
  color2: "#E8C9A8",
  color3: "#C98262",
  scale: 50,
  angle: 135,
  seed: 7,
}

const uniquePixels = (data: Uint8ClampedArray): number => {
  const seen = new Set<string>()
  for (let index = 0; index < data.length; index += 4) {
    seen.add(`${data[index]},${data[index + 1]},${data[index + 2]}`)
  }
  return seen.size
}

describe("pattern-generator", () => {
  it("declares the four inventory presets, locks and zero-file job contract", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["background-generator", "Background Generator", "images"],
      ["mesh-gradient-generator", "Mesh Gradient Generator", "images"],
      ["noise-texture-generator", "Noise Texture Generator", "images"],
      ["pattern-generator", "Pattern Generator", "images"],
    ])
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { kind: "background" },
      { kind: "mesh" },
      { kind: "noise" },
      { kind: "pattern", shape: "dots" },
    ])
    expect(meta.kind).toBe("job")
    expect(meta.accepts).toEqual({
      tokens: [],
      mimes: [],
      extensions: [],
      multiple: false,
      min: 0,
      max: 0,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    for (const preset of meta.presets) {
      expect(preset.alsoIn).toEqual([])
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("parses and mixes colors", () => {
    expect(parseColor("#F4F0E8")).toEqual({ r: 244, g: 240, b: 232 })
    expect(parseColor("#abc")).toEqual({ r: 170, g: 187, b: 204 })
    expect(parseColor("not a color")).toEqual({ r: 33, g: 29, b: 23 })
    expect(mixColor({ r: 0, g: 0, b: 0 }, { r: 100, g: 50, b: 25 }, 0.5)).toEqual({
      r: 50,
      g: 25,
      b: 13,
    })
    expect(mixColor({ r: 0, g: 0, b: 0 }, { r: 100, g: 50, b: 25 }, 9)).toEqual({
      r: 100,
      g: 50,
      b: 25,
    })
  })

  it("renders opaque deterministic pixels for every style", () => {
    for (const kind of ["background", "mesh", "noise", "pattern"] as const) {
      const first = renderTexture({ ...base, kind })
      const second = renderTexture({ ...base, kind })
      expect(first).toHaveLength(96 * 64 * 4)
      expect(first).toEqual(second)
      expect(uniquePixels(first)).toBeGreaterThan(2)
      for (let index = 3; index < first.length; index += 4) {
        expect(first[index]).toBe(255)
      }
    }
    const changed = renderTexture({ ...base, seed: 8 })
    expect(changed).not.toEqual(renderTexture(base))
  })

  it("changes the pattern with shape and scale", () => {
    const dots = renderTexture({ ...base, kind: "pattern", shape: "dots" })
    const stripes = renderTexture({ ...base, kind: "pattern", shape: "stripes" })
    const grid = renderTexture({ ...base, kind: "pattern", shape: "grid" })
    expect(dots).not.toEqual(stripes)
    expect(stripes).not.toEqual(grid)
    const dense = renderTexture({ ...base, kind: "pattern", scale: 90 })
    expect(dense).not.toEqual(dots)
    const gradientA = renderTexture({ ...base, angle: 0 })
    const gradientB = renderTexture({ ...base, angle: 270 })
    expect(gradientA).not.toEqual(gradientB)
  })

  it("keeps generated pixels inside the byte range at extreme fields", () => {
    const data = renderTexture({
      ...base,
      kind: "mesh",
      width: 32,
      height: 17,
      scale: 1,
      angle: 360,
      seed: 0,
      color1: "#000000",
      color2: "#FFFFFF",
      color3: "#FF0000",
    })
    expect(data).toHaveLength(32 * 17 * 4)
    for (const value of data) {
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThanOrEqual(255)
    }
  })
})
