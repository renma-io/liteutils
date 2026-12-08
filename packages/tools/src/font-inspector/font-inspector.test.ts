import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { isFontFile, parseFontMetadata } from "./font.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type FontValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<FontValues> = {}): FontValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const be16 = (value: number): ReadonlyArray<number> => [(value >> 8) & 255, value & 255]
const be32 = (value: number): ReadonlyArray<number> => [
  (value >>> 24) & 255,
  (value >>> 16) & 255,
  (value >>> 8) & 255,
  value & 255,
]

const utf16 = (value: string): ReadonlyArray<number> =>
  Array.from(value).flatMap((character) => be16(character.charCodeAt(0)))

const nameTable = (): Uint8Array => {
  const entries: ReadonlyArray<readonly [number, string]> = [
    [1, "Liteutils Sans"],
    [2, "Bold"],
    [4, "Liteutils Sans Bold"],
    [6, "LiteutilsSans-Bold"],
  ]
  const header = [...be16(0), ...be16(entries.length), ...be16(6 + entries.length * 12)]
  const strings = entries.flatMap(([, value]) => utf16(value))
  let offset = 0
  const records = entries.flatMap(([id, value]) => {
    const encoded = utf16(value)
    const record = [
      ...be16(3),
      ...be16(1),
      ...be16(0x0409),
      ...be16(id),
      ...be16(encoded.length),
      ...be16(offset),
    ]
    offset += encoded.length
    return record
  })
  return Uint8Array.from([...header, ...records, ...strings])
}

const sfnt = (tables: ReadonlyArray<readonly [string, Uint8Array]>): Uint8Array => {
  const head = new Uint8Array(54)
  head.set(be16(1000), 18)
  const maxp = new Uint8Array(6)
  maxp.set([0, 1, 0, 0, 0, 42])
  const hhea = new Uint8Array(36)
  hhea.set(be16(800), 4)
  hhea.set(be16(0xffff - 200 + 1), 6)
  hhea.set(be16(200), 8)
  const os2 = new Uint8Array(96)
  os2.set(be16(4), 0)
  os2.set(be16(700), 4)
  os2.set(be16(5), 6)
  const all: ReadonlyArray<readonly [string, Uint8Array]> = [
    ...tables,
    ["head", head],
    ["maxp", maxp],
    ["hhea", hhea],
    ["OS/2", os2],
  ]
  let offset = 12 + all.length * 16
  const records: Array<number> = []
  const bodies: Array<number> = []
  for (const [tag, table] of all) {
    records.push(
      ...Array.from(tag, (character) => character.charCodeAt(0)),
      ...be32(0),
      ...be32(offset),
      ...be32(table.length),
    )
    bodies.push(...table)
    offset += table.length
    while (offset % 4 !== 0) {
      bodies.push(0)
      offset += 1
    }
  }
  return Uint8Array.from([
    ...be32(0x00010000),
    ...be16(all.length),
    0,
    0,
    0,
    0,
    0,
    0,
    ...records,
    ...bodies,
  ])
}

describe("font-inspector", () => {
  it("declares the font preview job and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({ tokens: ["font"], multiple: false, min: 1, max: 1 })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.fields.size).toMatchObject({ default: 48, min: 12, max: 160 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["font-inspector", "Font Preview", "design"],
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
      text: "The quick brown fox jumps over the lazy dog\n0123456789",
      size: 48,
      width: 1000,
      background: "#F4F0E8",
      foreground: "#211D17",
      outputName: "font-preview.png",
    })
  })

  it("reads the name, metric and glyph tables from an SFNT font", () => {
    const metadata = parseFontMetadata(sfnt([["name", nameTable()]]))
    expect(metadata).toMatchObject({
      family: "Liteutils Sans",
      subfamily: "Bold",
      fullName: "Liteutils Sans Bold",
      postScriptName: "LiteutilsSans-Bold",
      unitsPerEm: 1000,
      glyphs: 42,
      weightClass: 700,
      widthClass: 5,
      ascender: 800,
      descender: -200,
      lineGap: 200,
      flavor: "sfnt",
    })
  })

  it("reports an unknown container instead of throwing", () => {
    expect(parseFontMetadata(Uint8Array.from([1, 2, 3]))).toEqual({ flavor: "unknown" })
    expect(parseFontMetadata(new Uint8Array(32))).toEqual({ flavor: "unknown" })
  })

  it("recognises font files by extension or MIME", () => {
    expect(isFontFile(new File(["x"], "Inter.woff2", { type: "" }))).toBe(true)
    expect(isFontFile(new File(["x"], "font.bin", { type: "font/ttf" }))).toBe(true)
    expect(isFontFile(new File(["x"], "notes.txt", { type: "text/plain" }))).toBe(false)
  })

  it("returns a notice instead of throwing for missing or non-font input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "font-inspector" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not a font")],
        values: values(),
        presetSlug: "font-inspector",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
