import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { frameName, frameTimes, sheetLayout, sheetName } from "./schedule.ts"

const values = (slug: string, overrides: Record<string, unknown> = {}): Record<string, unknown> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`missing preset ${slug}`)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults, preset.locked, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("video-frames", () => {
  it("covers the two file-producing inventory rows", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.presets.map((preset) => preset.slug)).toEqual(["video-frames", "video-thumbnails"])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Video Frame Extractor",
      "Video Thumbnails",
    ])
    expect(meta.presets.map((preset) => preset.locked?.focus)).toEqual(["frames", "sheet"])
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "many" })
    expect(meta.sample).toBe("video")
    for (const preset of meta.presets) {
      expect(preset.category).toBe("media")
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })

  it("decodes every preset's defaults", () => {
    expect(values("video-frames")).toMatchObject({
      focus: "frames",
      start: 0,
      interval: 1,
      count: 6,
      width: 640,
      format: "png",
    })
    expect(values("video-thumbnails")).toMatchObject({
      focus: "sheet",
      start: 0,
      interval: 2,
      count: 6,
      width: 480,
      columns: 3,
      background: "#FFFFFF",
    })
  })

  it("walks timestamps inside the clip and never repeats the last frame", () => {
    expect(frameTimes(2, { start: 0, interval: 1, count: 6 })).toEqual([0, 1])
    expect(frameTimes(10, { start: 1, interval: 2, count: 4 })).toEqual([1, 3, 5, 7])
    expect(frameTimes(10, { start: 1, interval: 2, count: 99 })).toHaveLength(5)
    expect(frameTimes(1, { start: 2, interval: 1, count: 3 })).toEqual([])
    expect(frameTimes(0, { start: 0, interval: 1, count: 3 })).toEqual([])
    expect(frameTimes(5, { start: 0, interval: 0.1, count: 3 })).toEqual([0, 0.1, 0.2])
    expect(frameTimes(0.2, { start: 0, interval: 0.1, count: 3 })).toEqual([0, 0.1])
  })

  it("names individual frames and contact sheets", () => {
    expect(frameName("clip.mp4", 0, "png")).toBe("clip-frame-01.png")
    expect(frameName("clip.mp4", 11, "jpeg")).toBe("clip-frame-12.jpg")
    expect(sheetName("clip.webm", "png")).toBe("clip-thumbnails.png")
    expect(frameName("no-extension", 0, "jpeg")).toBe("no-extension-frame-01.jpg")
  })

  it("lays out a grid without empty columns", () => {
    expect(sheetLayout(6, 3, 320, 180)).toEqual({
      columns: 3,
      rows: 2,
      width: 960,
      height: 360,
    })
    expect(sheetLayout(2, 4, 320, 180)).toEqual({
      columns: 2,
      rows: 1,
      width: 640,
      height: 180,
    })
    expect(sheetLayout(0, 3, 320, 180)).toEqual({
      columns: 1,
      rows: 1,
      width: 320,
      height: 180,
    })
    expect(sheetLayout(20, 99, 10, 10)).toMatchObject({ columns: 8, rows: 3 })
  })

  it("maps the legacy options with safe bounds", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("video-frames has no legacyOptions")
    expect(legacy({}, "video-frames")).toEqual({
      focus: "frames",
      start: 0,
      interval: 1,
      count: 6,
      width: 640,
      format: "png",
      quality: 88,
      columns: 3,
      background: "#FFFFFF",
    })
    expect(
      legacy(
        {
          focus: "sheet",
          start: "-2",
          interval: "999",
          count: "999",
          width: "99999",
          format: "jpeg",
          quality: "1",
          columns: "0",
          background: "#000000",
        },
        "video-thumbnails",
      ),
    ).toEqual({
      focus: "sheet",
      start: 0,
      interval: 60,
      count: 48,
      width: 1920,
      format: "jpeg",
      quality: 10,
      columns: 1,
      background: "#000000",
    })
  })
})
