import { describe, expect, it } from "vitest"
import { escapeJsonString, JsonStringError, unescapeJsonString } from "./strings.ts"

const ROUND_TRIP = [
  "",
  "plain text",
  'He said "hello"',
  "C:\\Users\\Ada",
  "line one\nline two\r\ntab\there",
  "\b\f",
  "Emoji 😀 and 名字",
  "separator \u2028 and \u2029",
  "\u0000\u0001\u001f",
]

describe("escapeJsonString", () => {
  it("wraps the text in a valid JSON string literal by default", () => {
    const escaped = escapeJsonString('Ada said "hello".\nPath: C:\\Users\\Ada', true)
    expect(escaped).toBe('"Ada said \\"hello\\".\\nPath: C:\\\\Users\\\\Ada"')
    expect(JSON.parse(escaped)).toBe('Ada said "hello".\nPath: C:\\Users\\Ada')
  })

  it("can omit the outer quotes", () => {
    expect(escapeJsonString('a "b"', false)).toBe('a \\"b\\"')
    expect(escapeJsonString("", false)).toBe("")
    expect(escapeJsonString("", true)).toBe('""')
  })

  it("escapes control characters and keeps Unicode readable", () => {
    expect(escapeJsonString("\u0000\u0001\u001f", true)).toBe('"\\u0000\\u0001\\u001f"')
    expect(escapeJsonString("😀 名字", true)).toBe('"😀 名字"')
  })

  it("round-trips every representative string", () => {
    for (const value of ROUND_TRIP) {
      expect(unescapeJsonString(escapeJsonString(value, true)), value).toBe(value)
      expect(unescapeJsonString(escapeJsonString(value, false)), value).toBe(value)
    }
  })
})

describe("unescapeJsonString", () => {
  it("decodes a quoted JSON string", () => {
    expect(unescapeJsonString('"line one\\nline two"')).toBe("line one\nline two")
    expect(unescapeJsonString('"\\uD83D\\uDE00"')).toBe("😀")
    expect(unescapeJsonString('""')).toBe("")
    expect(unescapeJsonString('  "padded"  ')).toBe("padded")
  })

  it("decodes bare escaped content without dropping its outer spaces", () => {
    expect(unescapeJsonString("line one\\nline two")).toBe("line one\nline two")
    expect(unescapeJsonString("\\u0041\\u00e9")).toBe("Aé")
    expect(unescapeJsonString('quote: \\"yes\\"')).toBe('quote: "yes"')
    expect(unescapeJsonString("  padded  ")).toBe("  padded  ")
    expect(unescapeJsonString("\\\\ \\/ \\b \\f \\r \\t")).toBe("\\ / \b \f \r \t")
  })

  it("rejects malformed escapes with the character position", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      ['"unclosed', /closing double quote/u],
      ['"bad\\q"', /valid quoted JSON string/u],
      ["bad\\x", /Unknown escape/u],
      ["bad\\", /ends with a backslash/u],
      ["bad\\u12", /four hexadecimal digits/u],
      ["bad\\u12xz", /four hexadecimal digits/u],
      ["line\nbreak", /Unescaped control character U\+000A/u],
      ["tab\there", /Unescaped control character U\+0009/u],
    ]
    for (const [value, message] of cases) {
      expect(() => unescapeJsonString(value), value).toThrow(JsonStringError)
      expect(() => unescapeJsonString(value), value).toThrow(message)
    }
  })

  it("keeps lone surrogate escapes intact", () => {
    expect(unescapeJsonString("\\uD800")).toHaveLength(1)
    expect(unescapeJsonString('"\\uD800"').charCodeAt(0)).toBe(0xd800)
  })
})
