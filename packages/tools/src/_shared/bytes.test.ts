import { describe, expect, it } from "vitest"
import {
  base64FromBytes,
  base64UrlFromBytes,
  bytesFromBase64,
  bytesFromBase64Url,
  bytesFromHex,
  concatBytes,
  hexFromBytes,
  utf8Bytes,
  utf8Text,
} from "./bytes.ts"

describe("shared bytes", () => {
  it("encodes the RFC 4648 Base64 vectors", () => {
    const vectors: ReadonlyArray<readonly [string, string]> = [
      ["", ""],
      ["f", "Zg=="],
      ["fo", "Zm8="],
      ["foo", "Zm9v"],
      ["foob", "Zm9vYg=="],
      ["fooba", "Zm9vYmE="],
      ["foobar", "Zm9vYmFy"],
    ]
    for (const [plain, encoded] of vectors) {
      expect(base64FromBytes(utf8Bytes(plain))).toBe(encoded)
      expect(utf8Text(bytesFromBase64(encoded))).toBe(plain)
    }
    expect(base64FromBytes(Uint8Array.of(0, 255, 128, 1))).toBe("AP+AAQ==")
  })

  it("round-trips Unicode, whitespace, missing padding and Base64URL", () => {
    const text = "héllo 🌍\nsecond line"
    const encoded = base64FromBytes(utf8Bytes(text))
    expect(utf8Text(bytesFromBase64(encoded))).toBe(text)
    expect(utf8Text(bytesFromBase64(" Z m 9 v "))).toBe("foo")
    expect(utf8Text(bytesFromBase64("Zm9v"))).toBe("foo")

    const bytes = Uint8Array.of(251, 255, 190)
    const url = base64UrlFromBytes(bytes)
    expect(url).toBe("-_--")
    expect(bytesFromBase64Url(url)).toEqual(bytes)
    expect(bytesFromBase64Url("AP-A")).toEqual(Uint8Array.of(0, 255, 128))
  })

  it("rejects malformed Base64 instead of silently truncating", () => {
    expect(() => bytesFromBase64("A")).toThrow(/not valid Base64/)
    expect(() => bytesFromBase64("Y=Q")).toThrow(/not valid Base64/)
    expect(() => bytesFromBase64("YQ=")).toThrow(/not valid Base64/)
    expect(() => bytesFromBase64("!!!!")).toThrow(/not valid Base64/)
    expect(() => bytesFromBase64Url("abc+")).toThrow(/not valid Base64/)
  })

  it("concatenates and converts hex without mutating inputs", () => {
    const first = Uint8Array.of(1, 2)
    const second = Uint8Array.of(3)
    expect(concatBytes(first, second)).toEqual(Uint8Array.of(1, 2, 3))
    expect(hexFromBytes(Uint8Array.of(0, 15, 255))).toBe("000fff")
    expect(bytesFromHex("000FFF")).toEqual(Uint8Array.of(0, 15, 255))
    expect(() => bytesFromHex("abc")).toThrow(/not valid hexadecimal/)
  })
})
