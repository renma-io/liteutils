import { describe, expect, it } from "vitest"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { bytesFile, context } from "../_shared/fileFixtures.ts"
import { makePng } from "../_shared/pdfFixtures.ts"

const ascii = (text: string): Uint8Array => new TextEncoder().encode(text)

const jpegWithMake = (): Uint8Array => {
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
  const jpeg = new DataView(bytes.buffer)
  jpeg.setUint16(0, 0xffd8, false)
  jpeg.setUint16(2, 0xffe1, false)
  jpeg.setUint16(4, app1Length, false)
  bytes.set(ascii("Exif\u0000\u0000"), 6)
  bytes.set(tiff, 12)
  jpeg.setUint16(bytes.length - 2, 0xffd9, false)
  return bytes
}

const run = async (files: ReadonlyArray<File>) =>
  definition.run({ files, values: {}, presetSlug: "exif-remover" }, context())

describe("exif-remover", () => {
  it("declares a worker cleaner for JPEG and PNG", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["image"],
      mimes: ["image/jpeg", "image/png"],
      extensions: [".jpg", ".jpeg", ".png"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.primaryAction).toBe("Wipe metadata")
    expect(meta.presets[0]?.slug).toBe("exif-remover")
  })

  it("removes the APP1 segment and keeps the JPEG markers", async () => {
    const source = jpegWithMake()
    const result = await run([bytesFile("camera.jpg", source, "image/jpeg")])
    expect(result.primaryText).toContain("Cleaned camera.jpg → camera-clean.jpg")
    expect(result.primaryText).toContain("Removed: 1 APP1 (EXIF/XMP) · 0 APP2 · 0 COM")
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("the first block is not a file")
    expect(block.name).toBe("camera-clean.jpg")
    expect(block.mime).toBe("image/jpeg")
    const cleaned = new Uint8Array(await block.data.arrayBuffer())
    expect([cleaned[0], cleaned[1]]).toEqual([0xff, 0xd8])
    expect([cleaned.at(-2), cleaned.at(-1)]).toEqual([0xff, 0xd9])
    expect(cleaned.byteLength).toBeLessThan(source.byteLength)
    expect(cleaned).toEqual(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]))
  })

  it("cleans a PNG and keeps a -clean name", async () => {
    const result = await run([makePng("photo.png")])
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("the first block is not a file")
    expect(block.name).toBe("photo-clean.png")
    expect(block.mime).toBe("image/png")
  })

  it("rejects other containers", async () => {
    await expect(run([bytesFile("notes.txt", ascii("hello"))])).rejects.toThrow(
      /JPEG or PNG/u,
    )
  })
})
