import { describe, expect, it } from "vitest"
import {
  detectType,
  digestHex,
  EXPECTED_MIME_BY_EXTENSION,
  extensionOf,
  hashAlgorithm,
  hexBytes,
  isZipSignature,
  relativePathOf,
  UNKNOWN_TYPE,
} from "./files.ts"
import { textFile, withRelativePath } from "./fileFixtures.ts"

const text = (value: string): Uint8Array => new TextEncoder().encode(value)

describe("shared file helpers", () => {
  it("normalizes every supported hash algorithm and falls back", () => {
    expect(hashAlgorithm("SHA-1")).toBe("SHA-1")
    expect(hashAlgorithm("sha-384")).toBe("SHA-384")
    expect(hashAlgorithm("SHA-512")).toBe("SHA-512")
    expect(hashAlgorithm("MD5")).toBe("SHA-256")
    expect(hashAlgorithm("", "SHA-1")).toBe("SHA-1")
  })

  it("hashes with Web Crypto and formats spaced hex", async () => {
    expect(await digestHex("SHA-256", text("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    )
    expect(await digestHex("SHA-1", text("abc"))).toBe("a9993e364706816aba3e25717850c26c9cd0d89d")
    expect(hexBytes(Uint8Array.of(0x50, 0x4b, 0x03, 0x04), 2)).toBe("50 4b")
  })

  it("reads file extensions and relative folder paths", () => {
    expect(extensionOf("photo.JPG")).toBe(".jpg")
    expect(extensionOf("README")).toBe("")
    expect(relativePathOf(textFile())).toBe("")
    expect(relativePathOf(withRelativePath(textFile(), "trip/photo.png"))).toBe("trip/photo.png")
  })

  it("detects common signatures without trusting the extension", () => {
    expect(detectType(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))).toEqual({
      label: "PNG image",
      mime: "image/png",
    })
    expect(detectType(text("%PDF-1.7"))).toEqual({
      label: "PDF document",
      mime: "application/pdf",
    })
    const zip = Uint8Array.of(0x50, 0x4b, 0x03, 0x04)
    expect(isZipSignature(zip)).toBe(true)
    expect(detectType(zip)).toEqual({ label: "ZIP archive", mime: "application/zip" })
    expect(detectType(Uint8Array.of(0x1f, 0x8b, 0x08))).toEqual({
      label: "GZIP archive",
      mime: "application/gzip",
    })
    expect(detectType(text("plain notes"))).toBe(UNKNOWN_TYPE)
    expect(EXPECTED_MIME_BY_EXTENSION[".png"]).toBe("image/png")
  })
})
