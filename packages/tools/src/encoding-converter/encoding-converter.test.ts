import { describe, expect, it } from "vitest"
import type { Block, Result } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta, EXPECTED_PRESET_SLUGS } from "./meta.ts"
import {
  CODEC_LABELS,
  CODEC_VALUES,
  ConversionError,
  countText,
  decodeText,
  encodeText,
  inspectText,
  type Codec,
} from "./codecs.ts"

type Preset = (typeof meta.presets)[number]

const LOCKED: Readonly<
  Record<
    string,
    { readonly codec?: Codec; readonly dir?: "encode" | "decode"; readonly mode?: "inspect" }
  >
> = {
  "ascii-converter": { codec: "decimal", dir: "encode" },
  "base32-encoder": { codec: "base32", dir: "encode" },
  "binary-converter": { codec: "binary", dir: "encode" },
  "code-point-converter": { codec: "codepoints", dir: "encode" },
  "hex-decoder": { codec: "hex", dir: "decode" },
  "hex-encoder": { codec: "hex", dir: "encode" },
  "morse-code": { codec: "morse", dir: "encode" },
  "octal-converter": { codec: "octal", dir: "encode" },
  rot13: { codec: "rot13", dir: "encode" },
  "unicode-converter": { codec: "unicode-escape", dir: "encode" },
  "unicode-inspector": { mode: "inspect" },
}

const NAMES: Readonly<Record<string, string>> = {
  "ascii-converter": "Text ⇄ ASCII Codes",
  "base32-encoder": "Base32 Encode / Decode",
  "binary-converter": "Text ⇄ Binary",
  "code-point-converter": "Text ⇄ Unicode Code Points",
  "hex-decoder": "Hex Decoder",
  "hex-encoder": "Hex Encoder",
  "morse-code": "Morse Code Translator",
  "octal-converter": "Text ⇄ Octal",
  rot13: "ROT13",
  "unicode-converter": "Unicode Escape Converter",
  "unicode-inspector": "Unicode Character Inspector",
}

const DEFAULT_TEXT: Readonly<Record<string, string>> = {
  "ascii-converter": "72 105",
  "base32-encoder": "JBSWY3DP",
  "binary-converter": "01001000 01101001",
  "code-point-converter": "65 128512",
  "hex-decoder": "Hello",
  "hex-encoder": "48 69",
  "morse-code": "... --- ...",
  "octal-converter": "110 151",
  rot13: "Uryyb, jbeyq!",
  "unicode-converter": "caf\\u00E9 \\uD83D\\uDE00",
}

const DEFAULT_INPUT: Readonly<Record<string, string>> = {
  "ascii-converter": "Hi",
  "base32-encoder": "Hello",
  "binary-converter": "Hi",
  "code-point-converter": "A😀",
  "hex-decoder": "48 65 6c 6c 6f",
  "hex-encoder": "Hi",
  "morse-code": "SOS",
  "octal-converter": "Hi",
  rot13: "Hello, world!",
  "unicode-converter": "café 😀",
  "unicode-inspector": "A😀",
}

const lockedOf = (preset: Preset): unknown => ("locked" in preset ? preset.locked : undefined)

const defaultsOf = (preset: Preset): unknown => ("defaults" in preset ? preset.defaults : undefined)

const firstBlock = (result: Result): Block => {
  const block = result.blocks[0]
  if (block === undefined) throw new Error("the result has no blocks")
  return block
}

const noticeOf = (result: Result): Extract<Block, { kind: "notice" }> => {
  const block = firstBlock(result)
  if (block.kind !== "notice") throw new Error(`the first block is ${block.kind}, not a notice`)
  return block
}

const expectConversionError = (run: () => unknown): void => {
  try {
    run()
  } catch (cause) {
    expect(cause).toBeInstanceOf(ConversionError)
    return
  }
  throw new Error("the call did not throw a ConversionError")
}

describe("encoding-converter metadata", () => {
  it("declares a deterministic split-text compute implementation", () => {
    expect(meta.id).toBe("encoding-converter")
    expect(meta.kind).toBe("compute")
    expect(meta.layout).toBe("split-text")
    expect(meta.icon).toBe("code")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text"])
    expect(definition.meta).toBe(meta)
    expect(definition.compute).toBeTypeOf("function")
  })

  it("declares exactly the shared fields and their visibility", () => {
    expect(Object.keys(meta.fields)).toEqual(["text", "mode", "codec", "dir"])
    const text = meta.fields.text
    expect(text.type).toBe("text")
    expect(text.primary).toBe(true)
    expect(text.multiline).toBe(true)
    expect(text.mono).toBe(true)

    const mode = meta.fields.mode
    expect(mode.type).toBe("choice")
    if (mode.type !== "choice") throw new Error("mode is not a choice")
    expect(mode.default).toBe("convert")
    expect(mode.options.map((option) => option.value)).toEqual(["convert", "inspect"])

    const codec = meta.fields.codec
    expect(codec.type).toBe("choice")
    if (codec.type !== "choice") throw new Error("codec is not a choice")
    expect(codec.default).toBe("hex")
    expect(codec.options.map((option) => option.value)).toEqual([...CODEC_VALUES])
    expect(codec.visibleWhen).toEqual({ field: "mode", is: ["convert"] })

    const dir = meta.fields.dir
    expect(dir.type).toBe("choice")
    if (dir.type !== "choice") throw new Error("dir is not a choice")
    expect(dir.default).toBe("encode")
    expect(dir.options.map((option) => option.value)).toEqual(["encode", "decode"])
    expect(dir.visibleWhen).toEqual({ field: "mode", is: ["convert"] })
  })

  it("ships exactly the eleven inventory presets, names, categories and locks", () => {
    expect(meta.presets).toHaveLength(11)
    expect(meta.presets.map((preset) => preset.slug)).toEqual([...EXPECTED_PRESET_SLUGS])
    for (const preset of meta.presets) {
      expect(preset.name).toBe(NAMES[preset.slug])
      expect(preset.category).toBe("developer")
      expect(lockedOf(preset)).toEqual(LOCKED[preset.slug])
      if (preset.slug === "unicode-inspector") {
        expect("alsoIn" in preset ? preset.alsoIn : undefined).toEqual(["text"])
      } else {
        expect("alsoIn" in preset).toBe(false)
      }
      expect(defaultsOf(preset)).toEqual({ text: DEFAULT_INPUT[preset.slug] })
    }
  })

  it("uses only inventory-safe locks", () => {
    for (const preset of meta.presets) {
      const locked = lockedOf(preset) as Record<string, string>
      for (const [key, value] of Object.entries(locked)) {
        const field = meta.fields[key as keyof typeof meta.fields]
        expect(field).toBeDefined()
        if (field?.type === "choice") {
          expect(field.options.some((option) => option.value === value)).toBe(true)
        }
      }
    }
  })

  it("keeps every description, keyword list, how-to and FAQ within the copy contract", () => {
    const names = new Set<string>()
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length ?? 0).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.faq.every((item) => item.q.length > 0 && item.a.length > 0)).toBe(true)
      expect(preset.copy.example?.length ?? 0).toBeGreaterThan(0)
      expect(names.has(preset.name)).toBe(false)
      names.add(preset.name)
    }
  })

  it("labels every codec", () => {
    expect(Object.keys(CODEC_LABELS)).toEqual([...CODEC_VALUES])
    for (const codec of CODEC_VALUES) expect(CODEC_LABELS[codec].length).toBeGreaterThan(0)
  })
})

describe("encoding-converter preset defaults", () => {
  const results = runPresetDefaults(definition)

  it("runs every preset without an error notice", () => {
    expect(results).toHaveLength(11)
    for (const result of results) {
      expect(result.blocks.some((block) => block.kind === "notice" && block.tone === "error")).toBe(
        false,
      )
    }
  })

  it("returns the promised default answer for every converter", () => {
    for (const [index, slug] of EXPECTED_PRESET_SLUGS.entries()) {
      const result = results[index]
      if (result === undefined) throw new Error(`missing result for ${slug}`)
      if (slug === "unicode-inspector") {
        expect(result.primaryText).toContain("U+0041")
        expect(result.primaryText).toContain("U+1F600")
        expect(firstBlock(result).kind).toBe("table")
      } else {
        expect(result.primaryText).toBe(DEFAULT_TEXT[slug])
        expect(firstBlock(result).kind).toBe("code")
      }
      expect(firstBlock(result).kind === "notice").toBe(false)
    }
  })

  it("is deterministic across two runs", () => {
    const again = runPresetDefaults(definition)
    expect(again.map((result) => result.primaryText)).toEqual(
      results.map((result) => result.primaryText),
    )
    expect(again.map((result) => result.blocks)).toEqual(results.map((result) => result.blocks))
  })
})

describe("encoding-converter round trips", () => {
  const cases: ReadonlyArray<readonly [Codec, string]> = [
    ["decimal", "Hello, world!"],
    ["base32", "Hello, 世界 😀"],
    ["binary", "Hello, 世界 😀"],
    ["codepoints", "A😀 café"],
    ["hex", "Hello, 世界 😀"],
    ["octal", "Hello, 世界 😀"],
    ["unicode-escape", "café 😀\\n"],
    ["morse", "SOS HELP"],
    ["rot13", "Hello, world!"],
  ]

  it("encodes and decodes every reversible codec to the same text", () => {
    for (const [codec, text] of cases) {
      const encoded = encodeText(codec, text)
      expect(encoded.length).toBeGreaterThan(0)
      expect(decodeText(codec, encoded)).toBe(text)
    }
  })

  it("keeps astral characters as one code point and round-trips their bytes", () => {
    expect(encodeText("codepoints", "😀")).toBe("128512")
    expect(decodeText("codepoints", "128512")).toBe("😀")
    expect(encodeText("unicode-escape", "😀")).toBe("\\uD83D\\uDE00")
    expect(decodeText("unicode-escape", "\\uD83D\\uDE00")).toBe("😀")
    expect(decodeText("unicode-escape", "\\u{1F600}")).toBe("😀")
    for (const codec of ["base32", "binary", "hex", "octal"] as const) {
      expect(decodeText(codec, encodeText(codec, "😀"))).toBe("😀")
    }
  })

  it("handles known Base32 RFC 4648 vectors", () => {
    expect(encodeText("base32", "f")).toBe("MY======")
    expect(encodeText("base32", "fo")).toBe("MZXQ====")
    expect(encodeText("base32", "foo")).toBe("MZXW6===")
    expect(encodeText("base32", "foob")).toBe("MZXW6YQ=")
    expect(encodeText("base32", "fooba")).toBe("MZXW6YTB")
    expect(encodeText("base32", "foobar")).toBe("MZXW6YTBOI======")
    expect(decodeText("base32", "mzxw6ytboi")).toBe("foobar")
    expect(decodeText("base32", "MZXW 6YTB OI")).toBe("foobar")
  })

  it("accepts friendly separators and prefixes while decoding", () => {
    expect(decodeText("decimal", "72,105")).toBe("Hi")
    expect(decodeText("decimal", "0x48 \\x69")).toBe("Hi")
    expect(decodeText("binary", "0b01001000, 01101001")).toBe("Hi")
    expect(decodeText("hex", "0x48, 0x69")).toBe("Hi")
    expect(decodeText("hex", "4869")).toBe("Hi")
    expect(decodeText("hex", "\\x48\\x69")).toBe("Hi")
    expect(decodeText("octal", "0o110 0o151")).toBe("Hi")
    expect(decodeText("octal", "110151")).toBe("Hi")
    expect(decodeText("codepoints", "U+0041 0x1F600")).toBe("A😀")
  })

  it("lets ROT13 hide and restore a message in one pass", () => {
    expect(encodeText("rot13", "Hello, world!")).toBe("Uryyb, jbeyq!")
    expect(decodeText("rot13", "Uryyb, jbeyq!")).toBe("Hello, world!")
    expect(encodeText("rot13", "abc XYZ 123")).toBe("nop KLM 123")
  })

  it("round-trips Unicode escapes and the supported short escapes", () => {
    const text = "line\\nnext\\ttab café 😀"
    expect(decodeText("unicode-escape", encodeText("unicode-escape", text))).toBe(text)
    expect(decodeText("unicode-escape", "\\u0041\\x42\\u{43}")).toBe("ABC")
    expect(decodeText("unicode-escape", "\\'\\\"\\\\")).toBe("'\"\\")
  })

  it("decodes Morse separators for slashes, pipes, runs and newlines", () => {
    expect(decodeText("morse", "... --- ...")).toBe("SOS")
    expect(decodeText("morse", "... --- ... / .... . .-.. .--.")).toBe("SOS HELP")
    expect(decodeText("morse", "... --- ... | .... . .-.. .--.")).toBe("SOS HELP")
    expect(decodeText("morse", "... --- ...   .... . .-.. .--.")).toBe("SOS HELP")
    expect(decodeText("morse", "... --- ...\n.... . .-.. .--.")).toBe("SOS HELP")
    expect(decodeText("morse", encodeText("morse", "HELLO, WORLD!"))).toBe("HELLO, WORLD!")
  })
})

describe("encoding-converter invalid input", () => {
  it("rejects non-ASCII text in the ASCII codec", () => {
    expectConversionError(() => encodeText("decimal", "café"))
    expectConversionError(() => decodeText("decimal", "128"))
    expectConversionError(() => decodeText("decimal", "not-a-code"))
  })

  it("rejects malformed Base32 values", () => {
    expectConversionError(() => decodeText("base32", "A"))
    expectConversionError(() => decodeText("base32", "MZXW6YTB1"))
    expectConversionError(() => decodeText("base32", "MZXW6YTBOI====="))
    expectConversionError(() => decodeText("base32", "MZXW6YTB=A"))
  })

  it("rejects malformed binary, hex and octal values", () => {
    expectConversionError(() => decodeText("binary", "0101"))
    expectConversionError(() => decodeText("binary", "01001002"))
    expectConversionError(() => decodeText("hex", "0"))
    expectConversionError(() => decodeText("hex", "zz"))
    expectConversionError(() => decodeText("hex", "ff"))
    expectConversionError(() => decodeText("octal", "89"))
    expectConversionError(() => decodeText("octal", "400"))
    expectConversionError(() => decodeText("octal", "1234"))
  })

  it("rejects code points outside Unicode and surrogate values", () => {
    expectConversionError(() => decodeText("codepoints", "1114112"))
    expectConversionError(() => decodeText("codepoints", "55296"))
    expectConversionError(() => decodeText("codepoints", "nope"))
  })

  it("rejects unknown and broken Unicode escapes", () => {
    expectConversionError(() => decodeText("unicode-escape", "\\q"))
    expectConversionError(() => decodeText("unicode-escape", "\\u12"))
    expectConversionError(() => decodeText("unicode-escape", "\\uD800"))
    expectConversionError(() => decodeText("unicode-escape", "\\uD800\\u0041"))
    expectConversionError(() => decodeText("unicode-escape", "\\u{110000}"))
    expectConversionError(() => decodeText("unicode-escape", "trailing\\"))
  })

  it("rejects unsupported Morse characters and codes", () => {
    expectConversionError(() => encodeText("morse", "hello ~"))
    expectConversionError(() => decodeText("morse", "........"))
    expectConversionError(() => decodeText("morse", "...--..."))
  })

  it("rejects lone surrogates before they can become U+FFFD", () => {
    const lone = "\uD800"
    for (const codec of [
      "decimal",
      "base32",
      "binary",
      "codepoints",
      "hex",
      "octal",
      "unicode-escape",
    ] as const) {
      expectConversionError(() => encodeText(codec, lone))
    }
    expectConversionError(() => decodeText("unicode-escape", "\\uD800"))
    expectConversionError(() => decodeText("unicode-escape", "\\uDC00"))
  })
})

describe("encoding-converter notices", () => {
  it("returns the empty-input notice for conversion and inspection", () => {
    expect(noticeOf(computeWith(definition, { text: "" }))).toMatchObject({
      tone: "error",
      title: "Paste text to convert.",
    })
    expect(noticeOf(computeWith(definition, { text: "", mode: "inspect" }))).toMatchObject({
      tone: "error",
      title: "Paste text to inspect.",
    })
  })

  it("turns bad decode input into an error notice instead of throwing", () => {
    const result = computeWith(definition, {
      codec: "base32",
      dir: "decode",
      text: "not base32!",
    })
    expect(noticeOf(result)).toMatchObject({
      tone: "error",
      title: "Could not convert this text",
    })
    expect(noticeOf(result).body).toContain("Base32")
  })

  it("turns an invalid UTF-8 byte sequence into an error notice", () => {
    expect(
      noticeOf(computeWith(definition, { codec: "hex", dir: "decode", text: "ff" })),
    ).toMatchObject({
      tone: "error",
      title: "Could not convert this text",
    })
  })
})

describe("encoding-converter inspector", () => {
  it("lists one row per code point with every encoded form", () => {
    const inspection = inspectText("A😀")
    expect(inspection.rows).toHaveLength(2)
    expect(inspection.rows).toEqual([
      {
        character: "A",
        codePoint: "U+0041",
        decimal: "65",
        utf8: "41",
        escape: "A",
        utf16: "0041",
      },
      {
        character: "😀",
        codePoint: "U+1F600",
        decimal: "128512",
        utf8: "F0 9F 98 80",
        escape: "\\uD83D\\uDE00",
        utf16: "D83D DE00",
      },
    ])
    expect(inspection).toMatchObject({
      codePoints: 2,
      utf16Units: 3,
      utf8Bytes: 5,
      loneSurrogates: 0,
    })
  })

  it("names whitespace and control characters in the table", () => {
    const inspection = inspectText(" \n\t")
    expect(inspection.rows.map((row) => row.character)).toEqual(["space", "line feed", "tab"])
    expect(inspection.rows.map((row) => row.escape)).toEqual([" ", "\\n", "\\t"])
  })

  it("shows a lone surrogate as invalid UTF-8 and warns", () => {
    const result = computeWith(definition, { text: "\uD800A", mode: "inspect" })
    const table = firstBlock(result)
    expect(table.kind).toBe("table")
    if (table.kind !== "table") throw new Error("the first block is not a table")
    expect(table.rows[0]?.slice(0, 4)).toEqual(["\\uD800", "U+D800", "55296", "invalid"])
    expect(table.rows[1]?.slice(0, 4)).toEqual(["A", "U+0041", "65", "41"])
    expect(result.blocks.some((block) => block.kind === "notice" && block.tone === "warn")).toBe(
      true,
    )
    expect(result.primaryText).toContain("U+D800")
  })

  it("counts code points and UTF-8 bytes in text", () => {
    expect(countText("A😀")).toEqual({ characters: 2, utf8Bytes: 5 })
  })
})
