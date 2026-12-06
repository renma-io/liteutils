import { describe, expect, it } from "vitest"
import { parseTiff, scanJpeg, stripImageMetadata } from "./exif.ts"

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

describe("exif helpers", () => {
  it("parses a little-endian TIFF directory", () => {
    expect(parseTiff(littleEndianTiff(), 0)).toEqual({ make: "Acme" })
  })

  it("finds the EXIF offset in a JPEG APP1 block", () => {
    expect(scanJpeg(jpegWithExif()).tiffStart).toBe(12)
  })

  it("strips the APP1 block without touching the image markers", () => {
    const source = jpegWithExif()
    const result = stripImageMetadata(source)
    expect(result.format).toBe("JPEG")
    expect(result.counts.app1).toBe(1)
    expect([...result.bytes]).toEqual([0xff, 0xd8, 0xff, 0xd9])
  })

  it("rejects a non-image byte string", () => {
    expect(() => stripImageMetadata(ascii("not an image"))).toThrow(/JPEG or PNG/u)
  })
})
