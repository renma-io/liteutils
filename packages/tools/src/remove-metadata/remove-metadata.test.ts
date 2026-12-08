import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { bytesFile, context, textFile } from "../_shared/fileFixtures.ts"

const ascii = (text: string): Uint8Array => new TextEncoder().encode(text)

const jpegWithExif = (): Uint8Array => {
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
  const app1Length = 2 + 6 + tiff.length
  const bytes = new Uint8Array(2 + 2 + app1Length + 2)
  const jpegView = new DataView(bytes.buffer)
  jpegView.setUint16(0, 0xffd8, false)
  jpegView.setUint16(2, 0xffe1, false)
  jpegView.setUint16(4, app1Length, false)
  bytes.set(ascii("Exif\u0000\u0000"), 6)
  bytes.set(tiff, 12)
  jpegView.setUint16(bytes.length - 2, 0xffd9, false)
  return bytes
}

describe("remove-metadata", () => {
  it("declares the file-output preset and its split from the metadata reader", () => {
    expect(meta.kind).toBe("job")
    expect(meta.id).toBe("remove-metadata")
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.accepts).toMatchObject({
      tokens: ["image"],
      mimes: ["image/jpeg", "image/png"],
      multiple: true,
      min: 1,
    })
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([["remove-metadata", "Remove Metadata", "images", ["security"]]])
    const preset = meta.presets[0]
    expect(preset?.keywords.length ?? 0).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length ?? 0).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    expect(preset?.description.length ?? 0).toBeLessThanOrEqual(120)
  })

  it("cleans several files in one run and reports each output", async () => {
    const result = await definition.run(
      {
        files: [
          bytesFile("first.jpg", jpegWithExif(), "image/jpeg"),
          bytesFile("second.jpg", jpegWithExif(), "image/jpeg"),
        ],
        values: {},
        presetSlug: "remove-metadata",
      },
      context(),
    )
    const fileBlocks = result.blocks.filter((block) => block.kind === "file")
    expect(fileBlocks).toHaveLength(2)
    expect(fileBlocks[0]).toMatchObject({ name: "first-clean.jpg", mime: "image/jpeg" })
    expect(fileBlocks[1]).toMatchObject({ name: "second-clean.jpg", mime: "image/jpeg" })
    expect(result.primaryText).toContain("Cleaned 2 of 2 files without re-encoding.")
    expect(result.primaryText).toContain("first.jpg → first-clean.jpg")
    expect(result.blocks.some((block) => block.kind === "table")).toBe(true)
  })

  it("keeps one bad file isolated and cleans the rest", async () => {
    const result = await definition.run(
      {
        files: [
          textFile("notes.txt", "hello"),
          bytesFile("good.jpg", jpegWithExif(), "image/jpeg"),
        ],
        values: {},
        presetSlug: "remove-metadata",
      },
      context(),
    )
    expect(result.blocks.filter((block) => block.kind === "file")).toHaveLength(1)
    expect(result.primaryText).toContain("notes.txt:")
    const notice = result.blocks.find((block) => block.kind === "notice")
    expect(notice).toMatchObject({ tone: "warn" })
  })

  it("returns an error notice when no file can be cleaned", async () => {
    const result = await definition.run(
      { files: [textFile("notes.txt", "hello")], values: {}, presetSlug: "remove-metadata" },
      context(),
    )
    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    expect(result.primaryText).toContain("0 of 1 files were cleaned")
  })
})
