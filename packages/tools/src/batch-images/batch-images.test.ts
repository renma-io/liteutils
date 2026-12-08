import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition, {
  batchArchiveName,
  batchDimensions,
  batchEntryName,
  batchFormat,
} from "./index.ts"
import { meta } from "./meta.ts"

type BatchValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<BatchValues> = {}): BatchValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("batch-images", () => {
  it("declares the legacy batch fields and many-image ZIP port", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["zip"], arity: "one" })
    expect(meta.fields.archiveName).toMatchObject({ default: "batch-images.zip" })
    expect(meta.fields.format).toMatchObject({ default: "webp" })
    expect(meta.fields.maxWidth).toMatchObject({ default: 1600, min: 16, max: 10_000 })
    expect(meta.fields.quality).toMatchObject({ default: 80, min: 1, max: 100 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Process")
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["batch-images", "Batch Image Processor", "images", []],
      ["batch-compress", "Batch Compressor", "images", []],
      ["batch-convert", "Batch Converter", "images", []],
      ["batch-resize", "Batch Resize", "images", []],
    ])
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.presets.find((preset) => preset.slug === "batch-compress")).toMatchObject({
      locked: { format: "webp", maxWidth: 10_000 },
    })
    expect(meta.presets.find((preset) => preset.slug === "batch-convert")).toMatchObject({
      locked: { maxWidth: 10_000 },
    })
    expect(meta.presets.find((preset) => preset.slug === "batch-resize")).toMatchObject({
      defaults: { maxWidth: 1280, quality: 85 },
    })
  })

  it("decodes the implementation defaults", () => {
    expect(values()).toEqual({
      archiveName: "batch-images.zip",
      format: "webp",
      maxWidth: 1600,
      quality: 80,
    })
    expect(values({ archiveName: "web.zip", format: "png", maxWidth: 640, quality: 50 })).toEqual({
      archiveName: "web.zip",
      format: "png",
      maxWidth: 640,
      quality: 50,
    })
  })

  it("scales down to the maximum width without enlarging", () => {
    expect(batchDimensions(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 })
    expect(batchDimensions(800, 600, 1600)).toEqual({ width: 800, height: 600 })
    expect(batchDimensions(4000, 3000, 16)).toEqual({ width: 16, height: 12 })
    expect(batchDimensions(4000, 3000, 0)).toEqual({ width: 16, height: 12 })
    expect(batchDimensions(4000, 3000, 20_000)).toEqual({ width: 4000, height: 3000 })
  })

  it("keeps the frozen entry and archive naming", () => {
    expect(batchFormat("jpg")).toBe("jpeg")
    expect(batchFormat("JPEG")).toBe("jpeg")
    expect(batchFormat("png")).toBe("png")
    expect(batchFormat("avif")).toBe("webp")
    expect(batchEntryName("folder/photo.png", "webp")).toBe("folder-photo.webp")
    expect(batchEntryName("photo", "jpg")).toBe("photo.jpg")
    expect(batchArchiveName("report")).toBe("report.zip")
    expect(batchArchiveName(" batch/images ")).toBe("batch-images.zip")
    expect(batchArchiveName("")).toBe("batch-images.zip")
  })

  it("maps every legacy option and clamps to the old ranges", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("batch-images must map legacy options")
    expect(legacy({}, "batch-images")).toEqual({
      archiveName: "batch-images.zip",
      format: "webp",
      maxWidth: 1600,
      quality: 80,
    })
    expect(
      legacy(
        { archiveName: "web.zip", format: "jpeg", maxWidth: "640", quality: "50" },
        "batch-images",
      ),
    ).toEqual({ archiveName: "web.zip", format: "jpeg", maxWidth: 640, quality: 50 })
    expect(
      legacy({ archiveName: "batch", format: "avif", maxWidth: "1", quality: "0" }, "batch-images"),
    ).toEqual({ archiveName: "batch", format: "webp", maxWidth: 16, quality: 1 })
    expect(legacy({ maxWidth: "99999", quality: "999" }, "batch-images")).toMatchObject({
      maxWidth: 10_000,
      quality: 100,
    })
  })
})
