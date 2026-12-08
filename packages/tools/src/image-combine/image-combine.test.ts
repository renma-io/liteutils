import { describe, expect, it } from "vitest"
import { meta } from "./meta.ts"
import definition from "./index.ts"
import { combineLayout, combineReceipt } from "./combine.ts"

describe("image-combine", () => {
  it("covers the three inventory rows with locked directions", () => {
    expect(meta.id).toBe("image-combine")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "image-combine",
      "screenshot-stitch-horizontal",
      "screenshot-stitch-vertical",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Image Combiner",
      "Stitch Images (Side by Side)",
      "Stitch Screenshots (Vertical)",
    ])
    expect(meta.presets[1]?.locked?.direction).toBe("horizontal")
    expect(meta.presets[2]?.locked?.direction).toBe("vertical")
    expect(meta.accepts).toMatchObject({ multiple: true, min: 2 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
  })

  it("lays images side by side at their original size", () => {
    const layout = combineLayout({
      sizes: [
        { width: 640, height: 420 },
        { width: 1, height: 1 },
      ],
      direction: "horizontal",
      gap: 0,
      margin: 0,
      align: "start",
    })
    expect(layout.width).toBe(641)
    expect(layout.height).toBe(420)
    expect(layout.placements).toEqual([
      { x: 0, y: 0, width: 640, height: 420 },
      { x: 640, y: 0, width: 1, height: 1 },
    ])
  })

  it("stacks images top to bottom and aligns the cross axis", () => {
    const layout = combineLayout({
      sizes: [
        { width: 100, height: 50 },
        { width: 200, height: 100 },
      ],
      direction: "vertical",
      gap: 10,
      margin: 5,
      align: "center",
    })
    expect(layout.width).toBe(210)
    expect(layout.height).toBe(170)
    expect(layout.placements).toEqual([
      { x: 55, y: 5, width: 100, height: 50 },
      { x: 5, y: 65, width: 200, height: 100 },
    ])
  })

  it("adds a margin and gap around a horizontal pair", () => {
    const layout = combineLayout({
      sizes: [
        { width: 100, height: 50 },
        { width: 200, height: 100 },
      ],
      direction: "horizontal",
      gap: 10,
      margin: 5,
      align: "center",
    })
    expect(layout.width).toBe(320)
    expect(layout.height).toBe(110)
    expect(layout.placements[0]).toEqual({ x: 5, y: 30, width: 100, height: 50 })
    expect(layout.placements[1]).toEqual({ x: 115, y: 5, width: 200, height: 100 })
  })

  it("returns an empty layout for no usable sizes", () => {
    expect(
      combineLayout({ sizes: [], direction: "horizontal", gap: 0, margin: 0, align: "start" }),
    ).toEqual({ width: 0, height: 0, placements: [] })
  })

  it("writes a receipt with the direction, count and output", () => {
    const common = {
      count: 2,
      width: 1280,
      height: 420,
      outputName: "combined.png",
      outputBytes: 2_048,
    }
    expect(combineReceipt({ ...common, direction: "horizontal" })).toContain(
      "Combined 2 images side by side into 1280 × 420 px.",
    )
    expect(combineReceipt({ ...common, direction: "vertical" })).toContain(
      "Stacked 2 images top to bottom into 1280 × 420 px.",
    )
    expect(combineReceipt({ ...common, direction: "vertical" })).toContain("Nothing was uploaded.")
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
