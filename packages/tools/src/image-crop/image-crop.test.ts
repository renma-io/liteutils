import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { cropGeometry, cropReceipt, parseRatio } from "./crop.ts"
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
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("decodes the preset defaults", () => {
    const decoded = decodeValues(meta.fields, {
      ratio: "1:1",
      offsetX: 50,
      offsetY: 50,
    })
    expect(decoded.issues).toEqual([])
    expect(decoded.values).toEqual({ ratio: "1:1", offsetX: 50, offsetY: 50 })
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
      ratio: "9:16",
      offsetX: 0,
      offsetY: 100,
    })
    expect(legacy({ ratio: "5:4", offsetX: "-4", offsetY: "200" }, "image-crop")).toEqual({
      ratio: "1:1",
      offsetX: 0,
      offsetY: 100,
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
