import { describe, expect, it } from "vitest"
import { meta } from "./meta.ts"
import definition from "./index.ts"
import {
  captionBlockTop,
  captionFontSize,
  captionLineHeight,
  captionPadding,
  captionReceipt,
  firstBaseline,
  wrapText,
} from "./caption.ts"

const measure = (text: string): number => text.length * 10

describe("image-caption", () => {
  it("covers the three inventory rows with locked layouts", () => {
    expect(meta.id).toBe("image-caption")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "add-caption",
      "add-text-to-image",
      "meme-generator",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Add Caption to Image",
      "Add Text to Image",
      "Meme Generator",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["caption", "text", "meme"])
    expect(meta.presets[0]?.alsoIn).toEqual(["social"])
    expect(meta.presets[2]?.alsoIn).toEqual(["social"])
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
  })

  it("wraps words at spaces and keeps explicit paragraphs", () => {
    expect(wrapText("one two three", 50, measure)).toEqual(["one", "two", "three"])
    expect(wrapText("one two", 70, measure)).toEqual(["one two"])
    expect(wrapText("first\n\nsecond", 100, measure)).toEqual(["first", "", "second"])
  })

  it("splits a word that is wider than the line", () => {
    expect(wrapText("abcdefgh", 30, measure)).toEqual(["abc", "def", "gh"])
  })

  it("keeps font size and padding proportional to the image", () => {
    expect(captionFontSize(400, 8)).toBe(32)
    expect(captionFontSize(10_000, 8)).toBe(220)
    expect(captionFontSize(100, 2)).toBe(12)
    expect(captionPadding(640, 420, 4)).toBe(17)
    expect(captionPadding(100, 100, 0)).toBe(6)
    expect(captionLineHeight(32, "caption")).toBe(40)
    expect(captionLineHeight(32, "meme")).toBe(36)
  })

  it("places the caption block at the top, centre and bottom without leaving the image", () => {
    expect(
      captionBlockTop({ imageHeight: 420, blockHeight: 80, position: "top", padding: 17 }),
    ).toBe(17)
    expect(
      captionBlockTop({ imageHeight: 420, blockHeight: 80, position: "bottom", padding: 17 }),
    ).toBe(323)
    expect(
      captionBlockTop({ imageHeight: 420, blockHeight: 80, position: "center", padding: 17 }),
    ).toBe(170)
    expect(
      captionBlockTop({ imageHeight: 100, blockHeight: 200, position: "bottom", padding: 17 }),
    ).toBe(17)
    expect(firstBaseline(17, 32, true, 28)).toBe(60)
  })

  it("writes an honest receipt for each mode", () => {
    const common = {
      sourceName: "sample.png",
      width: 640,
      height: 420,
      outputName: "captioned.png",
      outputBytes: 2_048,
      lines: 2,
    }
    expect(captionReceipt({ ...common, mode: "caption" })).toContain(
      "Added a caption to sample.png",
    )
    expect(captionReceipt({ ...common, mode: "text" })).toContain("Added text to sample.png")
    expect(captionReceipt({ ...common, mode: "meme" })).toContain("Made a meme from sample.png")
    expect(captionReceipt({ ...common, mode: "meme" })).toContain("Nothing was uploaded.")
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
