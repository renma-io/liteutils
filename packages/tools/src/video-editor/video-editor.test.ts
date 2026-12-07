import { describe, expect, it } from "vitest"
import { meta } from "./meta.ts"
import { resolveCropBox } from "../_shared/video.ts"

describe("video-editor", () => {
  it("declares the four inventory presets, locks and video contract", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["video-compress", "Compress Video", "media"],
      ["video-crop", "Crop Video", "media"],
      ["video-rotate", "Rotate / Flip Video", "media"],
      ["video-speed", "Change Video Speed", "media"],
    ])
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { mode: "compress" },
      { mode: "crop" },
      { mode: "rotate" },
      { mode: "speed" },
    ])
    expect(meta.kind).toBe("job")
    expect(meta.sample).toBe("video")
    expect(meta.produces).toEqual({ type: "files", tokens: ["video"], arity: "one" })
    expect(meta.accepts).toEqual({
      tokens: ["video"],
      mimes: ["video/*"],
      extensions: [".mp4", ".webm", ".mov", ".m4v"],
      multiple: false,
      min: 1,
    })
    for (const preset of meta.presets) {
      expect(preset.alsoIn).toEqual([])
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("shows only the fields for the selected edit", () => {
    expect(meta.fields.quality.visibleWhen).toEqual({ field: "mode", is: ["compress"] })
    expect(meta.fields.scale.visibleWhen).toEqual({ field: "mode", is: ["compress"] })
    for (const key of ["cropX", "cropY", "cropWidth", "cropHeight"] as const) {
      expect(meta.fields[key].visibleWhen).toEqual({ field: "mode", is: ["crop"] })
    }
    expect(meta.fields.rotation.visibleWhen).toEqual({ field: "mode", is: ["rotate"] })
    expect(meta.fields.flip.visibleWhen).toEqual({ field: "mode", is: ["rotate"] })
    expect(meta.fields.speed.visibleWhen).toEqual({ field: "mode", is: ["speed"] })
    expect(meta.fields.fps).toMatchObject({ default: 30, min: 1, max: 60 })
  })

  it("clamps a numeric crop box to the source frame", () => {
    expect(resolveCropBox(320, 180)).toEqual({ x: 0, y: 0, width: 320, height: 180 })
    expect(resolveCropBox(320, 180, { x: 80, y: 45, width: 160, height: 90 })).toEqual({
      x: 80,
      y: 45,
      width: 160,
      height: 90,
    })
    expect(resolveCropBox(320, 180, { x: -20, y: 999, width: 500, height: 500 })).toEqual({
      x: 0,
      y: 178,
      width: 320,
      height: 2,
    })
    expect(resolveCropBox(320, 180, { x: 300, y: 170, width: 0, height: 0 })).toEqual({
      x: 300,
      y: 170,
      width: 20,
      height: 10,
    })
    expect(resolveCropBox(320, 180, { x: 10, y: 10, width: 1, height: 1 })).toEqual({
      x: 10,
      y: 10,
      width: 2,
      height: 2,
    })
    expect(resolveCropBox(0, 0)).toEqual({ x: 0, y: 0, width: 2, height: 2 })
  })

  it("keeps the crop preset numeric and the speed range bounded", () => {
    expect(meta.presets.find((preset) => preset.slug === "video-crop")?.defaults).toMatchObject({
      cropX: 80,
      cropY: 45,
      cropWidth: 160,
      cropHeight: 90,
    })
    expect(meta.presets.find((preset) => preset.slug === "video-speed")?.defaults).toMatchObject({
      speed: 2,
    })
    expect(meta.fields.speed).toMatchObject({ min: 0.25, max: 4, step: 0.25 })
  })
})
