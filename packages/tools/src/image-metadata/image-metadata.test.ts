import { describe, expect, it } from "vitest"
import type { CodeBlock } from "@liteutils/toolkit"
import definition, { aspectRatio, dimensionSummary, megapixels, metadataReceipt } from "./index.ts"
import { meta } from "./meta.ts"
import { context, bytesFile } from "../_shared/fileFixtures.ts"

const ascii = (text: string): Uint8Array => new TextEncoder().encode(text)

const littleEndianTiff = (): Uint8Array => {
  const tiff = new Uint8Array(8 + 2 + 12 + 4 + 5)
  const view = new DataView(tiff.buffer)
  tiff[0] = 0x49
  tiff[1] = 0x49
  view.setUint16(2, 42, true)
  view.setUint32(4, 8, true)
  view.setUint16(8, 1, true)
  view.setUint16(10, 0x010f, true)
  view.setUint16(12, 2, true)
  view.setUint32(14, 5, true)
  view.setUint32(18, 26, true)
  view.setUint32(22, 0, true)
  tiff.set(ascii("Acme\u0000"), 26)
  return tiff
}

const jpegWithExif = (): Uint8Array => {
  const tiff = littleEndianTiff()
  const app1Length = 2 + 6 + tiff.length
  const bytes = new Uint8Array(2 + 2 + app1Length + 2)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, 0xffd8, false)
  view.setUint16(2, 0xffe1, false)
  view.setUint16(4, app1Length, false)
  bytes.set(ascii("Exif\u0000\u0000"), 6)
  bytes.set(tiff, 12)
  view.setUint16(bytes.length - 2, 0xffd9, false)
  return bytes
}

describe("image-metadata", () => {
  it("declares the two read-only presets with exact categories and cross-listings", () => {
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["image-dimensions", "Image Dimensions", "images", []],
      ["image-metadata", "Image Metadata", "images", ["security"]],
    ])
    expect(meta.kind).toBe("job")
    expect(meta.produces).toEqual({ type: "text", format: "json" })
    expect(meta.accepts).toMatchObject({ multiple: false, min: 1, max: 1 })
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("reduces aspect ratios and formats megapixels", () => {
    expect(aspectRatio(1920, 1080)).toBe("16:9")
    expect(aspectRatio(4000, 3000)).toBe("4:3")
    expect(aspectRatio(1000, 1000)).toBe("1:1")
    expect(aspectRatio(0, 10)).toBe("unknown")
    expect(megapixels(4000, 3000)).toBe("12")
    expect(megapixels(1920, 1080)).toBe("2.07")
    expect(dimensionSummary(1920, 1080)).toBe("1920 × 1080 px · 2.07 MP · 16:9")
  })

  it("builds the JSON receipt with dimensions, EXIF and GPS warnings", () => {
    const receipt = metadataReceipt(
      { name: "photo.jpg", size: 2048, type: "image/jpeg" },
      {
        format: "JPEG",
        width: 4000,
        height: 3000,
        exif: {
          make: "Acme",
          model: "Camera One",
          orientation: 6,
          gps: { latitude: 51.5, longitude: -0.12 },
        },
        warnings: [],
      },
    )
    expect(receipt).toMatchObject({
      file: "photo.jpg",
      bytes: 2048,
      format: "JPEG",
      dimensions: { width: 4000, height: 3000, megapixels: 12 },
      metadata: {
        make: "Acme",
        model: "Camera One",
        orientation: "6 (rotate 90° clockwise)",
        gps: { latitude: 51.5, longitude: -0.12 },
      },
    })
    expect(receipt.warnings?.[0]).toContain("GPS coordinates")
  })

  it("reads JPEG EXIF into the metadata receipt", async () => {
    const result = await definition.run(
      {
        files: [bytesFile("photo.jpg", jpegWithExif(), "image/jpeg")],
        values: {},
        presetSlug: "image-metadata",
      },
      context(),
    )
    const block = result.blocks[0]
    if (block?.kind !== "code") throw new Error("the first block is not code")
    const receipt = JSON.parse((block as CodeBlock).code) as {
      file: string
      format: string
      metadata: { make?: string }
      dimensions: unknown
    }
    expect(receipt.file).toBe("photo.jpg")
    expect(receipt.format).toBe("JPEG")
    expect(receipt.metadata.make).toBe("Acme")
    expect(receipt.dimensions).toBeNull()
    expect(result.primaryText).toContain('"make": "Acme"')
  })

  it("returns a notice when no file is staged", async () => {
    const result = await definition.run(
      { files: [], values: {}, presetSlug: "image-dimensions" },
      context(),
    )
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
