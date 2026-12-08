import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { adjustPixels, cropGeometry, cropReceipt, parseRatio, rotatedSize } from "./crop.ts"
import { context, textFile } from "../_shared/pdfFixtures.ts"

const values = (overrides: Record<string, unknown> = {}) => {
  const decoded = decodeValues(meta.fields, {
    ratio: "16:9",
    offsetX: 50,
    offsetY: 50,
    ...overrides,
  })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("image-crop", () => {
  it("declares the frozen crop fields and a main-thread batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.icon).toBe("crop")
    expect(meta.sample).toBe("image")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets[0]).toMatchObject({
      slug: "image-crop",
      name: "Image Cropper",
      description: "Crop to any aspect ratio, then export.",
    })
    expect(meta.fields.ratio).toMatchObject({ type: "choice", default: "1:1" })
    expect(meta.fields.offsetX).toMatchObject({ default: 50, min: 0, max: 100 })
    expect(meta.fields.offsetY).toMatchObject({ default: 50, min: 0, max: 100 })
    expect(meta.presets.map((preset) => preset.slug)).toEqual(["image-crop", "photo-editor"])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["crop", "edit"])
    expect(meta.presets[1]).toMatchObject({
      name: "Photo Editor",
      defaults: { ratio: "original" },
    })
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("decodes the preset defaults", () => {
    const decoded = decodeValues(meta.fields, {
      ratio: "1:1",
      offsetX: 50,
      offsetY: 50,
    })
    expect(decoded.issues).toEqual([])
    expect(decoded.values).toEqual({
      mode: "crop",
      ratio: "1:1",
      offsetX: 50,
      offsetY: 50,
      rotate: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
    })
  })

  it("fits the largest crop box and moves it between the offsets", () => {
    expect(cropGeometry(640, 420, values())).toMatchObject({
      width: 640,
      height: 360,
      left: 0,
      top: 30,
    })
    expect(cropGeometry(400, 400, values())).toMatchObject({
      width: 400,
      height: 225,
      left: 0,
      top: 88,
    })
    expect(cropGeometry(1200, 800, values({ ratio: "4:3", offsetX: 0, offsetY: 0 }))).toMatchObject(
      { width: 1067, height: 800, left: 0, top: 0 },
    )
    expect(
      cropGeometry(1200, 800, values({ ratio: "4:3", offsetX: 100, offsetY: 100 })),
    ).toMatchObject({ width: 1067, height: 800, left: 133, top: 0 })
  })

  it("keeps a square crop for a tall image and rejects a bad ratio", () => {
    expect(cropGeometry(300, 600, values({ ratio: "1:1" }))).toMatchObject({
      width: 300,
      height: 300,
      left: 0,
      top: 150,
    })
    expect(() => parseRatio("wide")).toThrow("Choose a valid crop ratio.")
    expect(() => parseRatio("0:1")).toThrow("Choose a valid crop ratio.")
  })

  it("keeps the original ratio when asked", () => {
    expect(cropGeometry(640, 420, values({ ratio: "original" }))).toMatchObject({
      width: 640,
      height: 420,
      left: 0,
      top: 0,
      ratio: { value: 640 / 420 },
    })
    expect(parseRatio("original")).toEqual({ width: 0, height: 0, value: 0 })
  })

  it("rotates the crop bounds and adjusts pixels", () => {
    expect(rotatedSize(640, 420, 90)).toEqual({ width: 420, height: 640 })
    expect(rotatedSize(640, 420, 0)).toEqual({ width: 640, height: 420 })
    const data = Uint8ClampedArray.from([100, 150, 200, 255])
    adjustPixels(data, 20, 0, 0)
    expect([...data]).toEqual([151, 201, 251, 255])
    const grey = Uint8ClampedArray.from([200, 100, 20, 255])
    adjustPixels(grey, 0, 0, -100)
    const luma = Math.round(0.2126 * 200 + 0.7152 * 100 + 0.0722 * 20)
    expect([...grey]).toEqual([luma, luma, luma, 255])
    const flat = Uint8ClampedArray.from([20, 80, 140, 255])
    adjustPixels(flat, 0, -100, 0)
    expect([...flat]).toEqual([128, 128, 128, 255])
  })

  it("writes the frozen receipt", () => {
    expect(
      cropReceipt(
        new File(["x"], "photo.jpg", { type: "image/jpeg" }),
        { width: 4000, height: 3000 },
        cropGeometry(4000, 3000, values({ offsetX: 100, offsetY: 0 })),
        values({ offsetX: 100, offsetY: 0 }),
      ),
    ).toBe("Cropped photo.jpg from 4000×3000 to 4000×2250 (16:9) at 100% / 0% offset.")
  })

  it("maps the legacy ratio and offsets", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("image-crop must map legacy options")
    expect(legacy({ ratio: "9:16", offsetX: "0", offsetY: "100" }, "image-crop")).toEqual({
      mode: "crop",
      ratio: "9:16",
      offsetX: 0,
      offsetY: 100,
      rotate: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
    })
    expect(legacy({ ratio: "5:4", offsetX: "-4", offsetY: "200" }, "image-crop")).toEqual({
      mode: "crop",
      ratio: "1:1",
      offsetX: 0,
      offsetY: 100,
      rotate: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
    })
    expect(
      legacy(
        {
          mode: "edit",
          ratio: "original",
          rotate: "999",
          brightness: "-999",
          contrast: "50",
          saturation: "50",
        },
        "photo-editor",
      ),
    ).toMatchObject({
      mode: "edit",
      ratio: "original",
      rotate: 180,
      brightness: -100,
      contrast: 50,
      saturation: 50,
    })
  })

  it("rejects a missing file and a non-image before opening a canvas", async () => {
    const batch = definition.batch
    if (batch === undefined) throw new Error("image-crop must have a batch")
    await expect(
      batch.run({ files: [], values: values(), presetSlug: "image-crop" }, context()),
    ).rejects.toThrow("Choose an image to crop.")
    await expect(
      batch.run({ files: [textFile()], values: values(), presetSlug: "image-crop" }, context()),
    ).rejects.toThrow("is not an image this tool can read")
  })
})
