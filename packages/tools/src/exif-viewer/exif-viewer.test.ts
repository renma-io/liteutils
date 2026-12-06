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
  definition.run({ files, values: {}, presetSlug: "exif-viewer" }, context())

describe("exif-viewer", () => {
  it("declares a worker inspector for JPEG and PNG", () => {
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
    expect(meta.produces).toEqual({ type: "text", format: "json" })
    expect(meta.primaryAction).toBe("Inspect")
    expect(meta.presets[0]?.slug).toBe("exif-viewer")
  })

  it("prints the frozen receipt fields for a JPEG with EXIF", async () => {
    const result = await run([bytesFile("camera.jpg", jpegWithMake(), "image/jpeg")])
    const receipt = JSON.parse(result.primaryText ?? "") as Record<string, unknown>
    expect(receipt).toMatchObject({
      file: "camera.jpg",
      mime: "image/jpeg",
      format: "JPEG",
      metadata: { make: "Acme" },
    })
  })

  it("warns about missing metadata in a PNG", async () => {
    const result = await run([makePng("photo.png")])
    const receipt = JSON.parse(result.primaryText ?? "") as Record<string, unknown>
    expect(receipt["format"]).toBe("PNG")
    expect(receipt["warnings"]).toContain("No PNG text or eXIf metadata was found.")
  })

  it("rejects formats outside JPEG and PNG", async () => {
    await expect(run([bytesFile("notes.txt", ascii("hello"))])).rejects.toThrow(
      /JPEG or PNG/u,
    )
  })
})
