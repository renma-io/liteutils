import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { imageFileName, pageLabelFor, rasterToRgba } from "./images.ts"
import { context, textFile } from "../_shared/pdfFixtures.ts"

type ImagesValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ImagesValues> = {}): ImagesValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("pdf-images", () => {
  it("declares the PDF-to-image job and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.fields.pages).toMatchObject({ type: "text", default: "all" })
    expect(meta.fields.quality).toMatchObject({
      default: 90,
      visibleWhen: { field: "format", is: ["jpeg"] },
    })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-images", "Extract PDF Images", "images"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({
      pages: "all",
      minSize: 32,
      format: "png",
      quality: 90,
      prefix: "image",
    })
    expect(values({ format: "jpeg", quality: 60, pages: "1-2" })).toMatchObject({
      format: "jpeg",
      quality: 60,
      pages: "1-2",
    })
  })

  it("expands RGB, RGBA and one-bit grey rasters to RGBA", () => {
    expect([
      ...(rasterToRgba({ width: 1, height: 1, kind: 2, data: Uint8Array.of(10, 20, 30) }) ?? []),
    ]).toEqual([10, 20, 30, 255])
    expect([
      ...(rasterToRgba({ width: 1, height: 1, kind: 3, data: Uint8Array.of(1, 2, 3, 4) }) ?? []),
    ]).toEqual([1, 2, 3, 4])
    expect([
      ...(rasterToRgba({ width: 2, height: 1, kind: 1, data: Uint8Array.of(0b10000000) }) ?? []),
    ]).toEqual([255, 255, 255, 255, 0, 0, 0, 255])
    expect(rasterToRgba({ width: 0, height: 4 })).toBeUndefined()
    expect(rasterToRgba({ width: 2, height: 2 })).toBeUndefined()
  })

  it("names files by page and one-based image index", () => {
    expect(imageFileName("report", "image", 3, 2, "png")).toBe("report-image-p3-2.png")
    expect(pageLabelFor([0, 2, 4])).toBe("1, 3, 5")
  })

  it("returns a notice instead of throwing for missing or non-PDF input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "pdf-images" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      { files: [textFile("notes.txt", "not a pdf")], values: values(), presetSlug: "pdf-images" },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
