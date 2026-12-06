import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { bytesFile, context, textFile } from "../_shared/fileFixtures.ts"

type InspectorValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<InspectorValues> = {}): InspectorValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<InspectorValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "file-inspector" }, context())

const png = (): Uint8Array =>
  Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01)

describe("file-inspector", () => {
  it("declares one worker implementation with two presets", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["any"],
      mimes: ["*/*"],
      extensions: [],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.fields.mode).toMatchObject({ default: "inspect" })
    expect(meta.sample).toBe("zip")
    expect(meta.primaryAction).toBe("Inspect")
    expect(meta.presets).toMatchObject([
      { slug: "file-inspector", name: "File Inspector", locked: { mode: "inspect" } },
      { slug: "file-type-detector", name: "File Type Detector", locked: { mode: "types" } },
    ])
  })

  it("reads a PNG signature and its metadata", async () => {
    const result = await run([bytesFile("logo.png", png(), "image/png")])
    expect(result.primaryText).toContain("File Peek · logo.png")
    expect(result.primaryText).toContain("Type: PNG image")
    expect(result.primaryText).toContain("MIME: image/png")
    expect(result.primaryText).toContain("Extension: .png")
    expect(result.primaryText).toContain("Magic bytes (first 10):")
    expect(result.primaryText).toContain("0x0000  89 50 4e 47 0d 0a 1a 0a 00 01")
    expect(result.blocks[0]).toMatchObject({ kind: "stats" })
    expect(result.blocks[1]).toMatchObject({ kind: "code" })
  })

  it("warns when the extension disagrees with the bytes", async () => {
    const result = await run([bytesFile("photo.png", new TextEncoder().encode("%PDF-1.7"))])
    expect(result.primaryText).toContain("Type: PDF document")
    expect(result.primaryText).toContain(
      "Warning: the extension .png usually means image/png, but the bytes say application/pdf.",
    )
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(true)
  })

  it("lists several detected types in type-sniffing mode", async () => {
    const result = await run(
      [
        bytesFile("unknown", png()),
        textFile("notes.txt", "plain"),
        bytesFile("archive.bin", Uint8Array.of(0x50, 0x4b, 0x03, 0x04)),
      ],
      { mode: "types" },
    )
    expect(result.primaryText).toContain("Type Sniff · content only")
    expect(result.primaryText).toContain("3 files checked")
    expect(result.primaryText).toContain("Type: PNG image")
    expect(result.primaryText).toContain("Type: Unknown")
    expect(result.primaryText).toContain("Type: ZIP archive")
    expect(result.blocks[1]).toMatchObject({ kind: "table" })
  })

  it("ignores extra file-peek files and handles an empty file", async () => {
    const result = await run([textFile("one.txt", "a"), textFile("two.txt", "b")])
    expect(result.primaryText).toContain("Ignoring 1 extra file on the desk.")
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(true)

    const empty = await run([textFile("empty.txt", "")])
    expect(empty.primaryText).toContain("Type: Unknown")
    expect(empty.primaryText).toContain("Magic bytes (first 0):")
  })

  it("inspects a file's signature and maps both legacy slugs", async () => {
    const inspect = definition.inspect
    if (inspect === undefined) throw new Error("file-inspector must declare inspect facts")
    expect(await inspect(bytesFile("logo.png", png()))).toEqual([
      { label: "Signature", value: "PNG image" },
    ])

    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("file-inspector must map legacy options")
    expect(legacy({}, "file-inspector")).toEqual({ mode: "inspect" })
    expect(legacy({}, "file-type-detector")).toEqual({ mode: "types" })
  })
})
