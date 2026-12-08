import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { asciiFromPixels } from "./ascii.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type AsciiValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<AsciiValues> = {}): AsciiValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const pixels = (...values: ReadonlyArray<number>): Uint8ClampedArray =>
  Uint8ClampedArray.from(values)

describe("image-ascii", () => {
  it("declares the image-to-text job and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({ tokens: ["image"], multiple: false, min: 1 })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["image-to-ascii", "Image to ASCII Art", "images"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["text"])
    expect(meta.fields.columns).toMatchObject({ default: 100, min: 20, max: 300 })
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({
      columns: 100,
      charset: "standard",
      invert: false,
      aspect: 0.5,
    })
  })

  it("maps luminance to the standard and block characters", () => {
    const art = asciiFromPixels(pixels(0, 0, 0, 255, 255, 255, 255, 255), 2, 1, {
      columns: 2,
      charset: "standard",
      invert: false,
      aspect: 1,
    })
    expect(art).toEqual({ text: "@ ", columns: 2, rows: 1, opaque: 2 })

    const blocks = asciiFromPixels(pixels(0, 0, 0, 255, 255, 255, 255, 255), 2, 1, {
      columns: 2,
      charset: "blocks",
      invert: false,
      aspect: 1,
    })
    expect(blocks.text).toBe("█ ")
  })

  it("inverts the ramp and treats transparent pixels as white", () => {
    const inverted = asciiFromPixels(pixels(0, 0, 0, 255, 0, 0, 0, 0), 2, 1, {
      columns: 2,
      charset: "standard",
      invert: true,
      aspect: 1,
    })
    expect(inverted.text).toBe(" @")
    expect(inverted.opaque).toBe(1)
  })

  it("derives rows from the aspect ratio and column count", () => {
    const art = asciiFromPixels(new Uint8ClampedArray(40 * 20 * 4).fill(255), 40, 20, {
      columns: 20,
      charset: "standard",
      invert: false,
      aspect: 0.5,
    })
    expect(art.rows).toBe(5)
    expect(art.text.split("\n")).toHaveLength(5)
  })

  it("returns a notice instead of throwing for empty or non-image input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "image-to-ascii" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not an image")],
        values: values(),
        presetSlug: "image-to-ascii",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
