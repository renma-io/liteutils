import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type VideoToGifValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<VideoToGifValues> = {}): VideoToGifValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<VideoToGifValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "video-to-gif" }, context())

describe("video-to-gif", () => {
  it("keeps the frozen range, fps, width and loop fields", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.start).toMatchObject({ type: "number", default: 0, min: 0, step: 0.1 })
    expect(meta.fields.end).toMatchObject({ type: "number", default: 1.5, min: 0.1, step: 0.1 })
    expect(meta.fields.fps).toMatchObject({ type: "number", default: 10, min: 1, max: 30 })
    expect(meta.fields.width).toMatchObject({ type: "number", default: 320, min: 32, max: 1280 })
    expect(meta.fields.loop).toMatchObject({ type: "toggle", default: true })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("video")
    expect(meta.primaryAction).toBe("Make GIF")
    expect(meta.produces).toEqual({ type: "files", tokens: ["image"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("video-to-gif")
  })

  it("maps and clamps saved GIF settings", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("video-to-gif must map legacy options")
    expect(legacy({}, "video-to-gif")).toEqual({
      start: 0,
      end: 1.5,
      fps: 10,
      width: 320,
      loop: true,
    })
    expect(
      legacy({ start: "0.2", end: "1", fps: "5", width: "160", loop: "false" }, "video-to-gif"),
    ).toEqual({ start: 0.2, end: 1, fps: 5, width: 160, loop: false })
    expect(
      legacy({ start: "-1", end: "0", fps: "0", width: "9", loop: "off" }, "video-to-gif"),
    ).toEqual({ start: 0, end: 0.1, fps: 1, width: 32, loop: false })
    expect(
      legacy({ start: "0", end: "2", fps: "99", width: "4000", loop: "true" }, "video-to-gif"),
    ).toEqual({ start: 0, end: 2, fps: 30, width: 1280, loop: true })
  })

  it("returns a notice for a missing video", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not make this GIF",
      body: "Choose a short video to turn into a GIF.",
    })
  })

  it("returns a notice for a non-video file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not make this GIF",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not a video")
  })

  it("decodes loop and numeric values", () => {
    expect(values({ loop: false, fps: 6, width: 160 })).toMatchObject({
      loop: false,
      fps: 6,
      width: 160,
    })
  })
})
