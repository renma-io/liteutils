import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type VideoResizeValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<VideoResizeValues> = {}): VideoResizeValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<VideoResizeValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "video-resize" }, context())

describe("video-resize", () => {
  it("keeps the frozen width, height, frame-rate and quality fields", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.width).toMatchObject({ type: "number", default: 320, min: 16, max: 3840 })
    expect(meta.fields.height).toMatchObject({ type: "number", default: 180, min: 16, max: 2160 })
    expect(meta.fields.fps).toMatchObject({ type: "number", default: 24, min: 1, max: 60 })
    expect(meta.fields.quality).toMatchObject({ type: "choice", default: "medium" })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("video")
    expect(meta.primaryAction).toBe("Resize")
    expect(meta.produces).toEqual({ type: "files", tokens: ["video"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("video-resize")
  })

  it("maps and clamps saved size settings", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("video-resize must map legacy options")
    expect(legacy({}, "video-resize")).toEqual({
      width: 320,
      height: 180,
      fps: 24,
      quality: "medium",
    })
    expect(
      legacy({ width: "160", height: "90", fps: "30", quality: "high" }, "video-resize"),
    ).toEqual({ width: 160, height: 90, fps: 30, quality: "high" })
    expect(
      legacy({ width: "2", height: "9999", fps: "0", quality: "best" }, "video-resize"),
    ).toEqual({ width: 16, height: 2160, fps: 1, quality: "medium" })
    expect(
      legacy({ width: "9999", height: "2", fps: "99", quality: "low" }, "video-resize"),
    ).toEqual({ width: 3840, height: 16, fps: 60, quality: "low" })
  })

  it("returns a notice for a missing video", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not resize this video",
      body: "Choose a video to resize.",
    })
  })

  it("returns a notice for a non-video file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not resize this video",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not a video")
  })

  it("decodes the size and quality values", () => {
    expect(values({ width: 640, height: 360, fps: 12, quality: "low" })).toMatchObject({
      width: 640,
      height: 360,
      fps: 12,
      quality: "low",
    })
  })
})
