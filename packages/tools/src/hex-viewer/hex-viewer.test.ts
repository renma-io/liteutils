import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, { findOccurrences, hexDumpRows, parseSearchPattern } from "./index.ts"
import { meta } from "./meta.ts"
import { bytesFile, context, textFile } from "../_shared/fileFixtures.ts"

type HexValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<HexValues> = {}): HexValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<HexValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "hex-viewer" }, context())

describe("hex-viewer", () => {
  it("declares a worker dump with the legacy byte range", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: ["*/*"],
      extensions: [],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.fields.bytes).toMatchObject({ default: 256, min: 16, max: 4096 })
    expect(meta.fields.search).toMatchObject({ default: "" })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("View hex")
    expect(meta.presets[0]?.slug).toBe("hex-viewer")
  })

  it("dumps offset, hex and ASCII with a padded grid", async () => {
    const file = bytesFile("magic.bin", Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x41, 0x42]))
    const result = await run([file])
    expect(result.primaryText).toContain("Hex Peek · magic.bin")
    expect(result.primaryText).toContain("6 B")
    expect(result.primaryText).toContain(
      "00000000  50 4b 03 04 41 42 00 00  00 00 00 00 00 00 00 00  |PK..AB          |",
    )
    expect(result.blocks[1]).toMatchObject({ kind: "code" })
  })

  it("searches text and hex bytes and marks matching rows", async () => {
    const file = bytesFile("magic.bin", Uint8Array.from([0x50, 0x4b, 0x03, 0x04, 0x41, 0x42]))
    const text = await run([file], { search: "AB" })
    expect(text.primaryText).toContain('Search "AB" (text, 2 bytes): 1 match')
    expect(text.primaryText).toContain("0x00000004 (4)  41 42")
    expect(text.primaryText).toContain("← match")
    expect(text.blocks.some((block) => block.kind === "table")).toBe(true)

    const hex = await run([file], { search: "50 4B" })
    expect(hex.primaryText).toContain('Search "50 4B" (hex, 2 bytes): 1 match')
    expect(hex.primaryText).toContain("0x00000000 (0)")
  })

  it("explains a search miss and handles empty files", async () => {
    const miss = await run([textFile("notes.txt", "hello")], { search: "zzz" })
    expect(miss.primaryText).toContain('Search "zzz" (text): no matches in the first 4 KB.')
    expect(miss.blocks.some((block) => block.kind === "notice")).toBe(true)

    const empty = await run([textFile("empty.txt", "")])
    expect(empty.primaryText).toContain("Whole file shown.")
    expect(empty.blocks.some((block) => block.kind === "code")).toBe(false)
  })

  it("inspects the first bytes and keeps the parser deterministic", async () => {
    const inspect = definition.inspect
    if (inspect === undefined) throw new Error("hex-viewer must declare inspect facts")
    expect(await inspect(bytesFile("magic.bin", Uint8Array.of(0x50, 0x4b)))).toEqual([
      { label: "First bytes", value: "50 4b" },
    ])
    expect(await inspect(textFile("empty.txt", ""))).toEqual([
      { label: "First bytes", value: "(empty file)" },
    ])

    expect(parseSearchPattern("")).toBeUndefined()
    expect(parseSearchPattern("0x4b")).toEqual({ bytes: Uint8Array.of(0x4b), mode: "hex" })
    expect(parseSearchPattern("50 4B 03:04")).toEqual({
      bytes: Uint8Array.of(0x50, 0x4b, 0x03, 0x04),
      mode: "hex",
    })
    expect(parseSearchPattern("AB")).toEqual({
      bytes: new TextEncoder().encode("AB"),
      mode: "text",
    })
    expect(findOccurrences(Uint8Array.of(1, 2, 1, 2), Uint8Array.of(1, 2))).toEqual([0, 2])
    expect(hexDumpRows(Uint8Array.of(0x41), 1, [], 0)).toEqual([
      "00000000  41 00 00 00 00 00 00 00  00 00 00 00 00 00 00 00  |A               |",
    ])
  })

  it("clamps the legacy options", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("hex-viewer must map legacy options")
    expect(legacy({}, "hex-viewer")).toEqual({ search: "", bytes: 256 })
    expect(legacy({ search: "PK", bytes: "64" }, "hex-viewer")).toEqual({
      search: "PK",
      bytes: 64,
    })
    expect(legacy({ bytes: "1" }, "hex-viewer")).toEqual({ search: "", bytes: 16 })
    expect(legacy({ bytes: "9999" }, "hex-viewer")).toEqual({ search: "", bytes: 4096 })
  })
})
