import { describe, expect, it } from "vitest"
import {
  colorDistance,
  effectiveMime,
  exportFormat,
  extensionOf,
  formatBytes,
  formatForFile,
  fileStem,
  guardCanvas,
  ImageInputError,
  inkFor,
  isImageFile,
  nearestSeedDistance,
  normalizeHexColor,
  parseHexColor,
  percentLabel,
  relativeLuminance,
  requireImageFile,
  withSuffix,
} from "./image.ts"

const bytes = (...values: ReadonlyArray<number>): Uint8Array => Uint8Array.from(values)

describe("shared image helpers", () => {
  it("normalizes the legacy hex colour inputs", () => {
    expect(parseHexColor("#2A9D8F")).toEqual({ r: 42, g: 157, b: 143 })
    expect(parseHexColor("abc")).toEqual({ r: 170, g: 187, b: 204 })
    expect(parseHexColor("red")).toBeUndefined()
    expect(normalizeHexColor("#abc", "#000000")).toBe("#AABBCC")
    expect(normalizeHexColor(" 2a9d8f ", "#000000")).toBe("#2A9D8F")
    expect(normalizeHexColor("not a colour", "#E4572E")).toBe("#E4572E")
  })

  it("picks readable ink from the luminance, like the frozen favicon and watermark", () => {
    expect(relativeLuminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5)
    expect(relativeLuminance({ r: 0, g: 0, b: 0 })).toBe(0)
    expect(inkFor("#FFFFFF")).toBe("#211D17")
    expect(inkFor("#000000")).toBe("#F4F0E8")
    expect(inkFor("not a colour")).toBe("#211D17")
  })

  it("maps formats, extensions and MIME types from the frozen tables", () => {
    expect(exportFormat("JPG", "png")).toBe("jpeg")
    expect(exportFormat("jpeg", "png")).toBe("jpeg")
    expect(exportFormat("webp", "png")).toBe("webp")
    expect(exportFormat("avif", "png")).toBe("avif")
    expect(exportFormat("bogus", "png")).toBe("png")
    expect(extensionOf("photo.JPG")).toBe("jpg")
    expect(extensionOf("no extension")).toBe("")
    expect(effectiveMime(new File([], "photo.JPG"))).toBe("image/jpeg")
    expect(effectiveMime(new File([], "photo.png", { type: "image/jpg" }))).toBe("image/jpeg")
    expect(effectiveMime(new File([], "notes.txt"))).toBe("")
    expect(isImageFile(new File([], "vector.svg"))).toBe(true)
    expect(isImageFile(new File([], "notes.txt"))).toBe(false)
    expect(formatForFile(new File([], "photo.jpeg"))).toBe("jpeg")
    expect(formatForFile(new File([], "photo.webp"))).toBe("webp")
    expect(formatForFile(new File([], "photo.png"))).toBe("png")
    expect(formatForFile(new File([], "photo.gif"))).toBe("png")
  })

  it("keeps the old byte and percentage wording", () => {
    expect(formatBytes(500)).toBe("500 B")
    expect(formatBytes(1024)).toBe("1 KB")
    expect(formatBytes(1536)).toBe("1.5 KB")
    expect(formatBytes(2.5 * 1024 * 1024)).toBe("2.5 MB")
    expect(percentLabel(12.34)).toBe("12.3%")
    expect(percentLabel(100)).toBe("100%")
  })

  it("builds output names and rejects non-images", () => {
    expect(fileStem("folder/photo.PNG")).toBe("folder/photo")
    expect(fileStem("README")).toBe("README")
    expect(withSuffix("photo.PNG", "-compressed", "webp")).toBe("photo-compressed.webp")
    expect(withSuffix("archive.tar.gz", "", "png")).toBe("archive.tar.png")
    expect(requireImageFile(new File([], "photo.png"))).toBeInstanceOf(File)
    expect(() => requireImageFile(new File([], "notes.txt"))).toThrow(ImageInputError)
    expect(() => requireImageFile(new File([], "notes.txt"))).toThrow(/is not an image/iu)
  })

  it("guards the canvas size at the frozen limits", () => {
    expect(() => guardCanvas(0, 10)).toThrow(/at least 1/iu)
    expect(() => guardCanvas(Number.NaN, 10)).toThrow(/at least 1/iu)
    expect(() => guardCanvas(12_001, 10)).toThrow(/canvas stays comfortable/iu)
    expect(() => guardCanvas(12_000, 4_001)).toThrow(/canvas stays comfortable/iu)
    expect(() => guardCanvas(12_000, 4_000)).not.toThrow()
  })

  it("measures colour distance against seeds", () => {
    const data = new Uint8ClampedArray([255, 255, 255, 255, 0, 0, 0, 255])
    expect(colorDistance(data, 0, { r: 255, g: 255, b: 255 })).toBe(0)
    expect(colorDistance(data, 4, { r: 255, g: 255, b: 255 })).toBeCloseTo(255, 5)
    expect(
      nearestSeedDistance(data, 4, [
        { r: 255, g: 255, b: 255 },
        { r: 10, g: 10, b: 10 },
      ]),
    ).toBeCloseTo(10, 5)
    expect(bytes(1, 2, 3)).toHaveLength(3)
  })
})
