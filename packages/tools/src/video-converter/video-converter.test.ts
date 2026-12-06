import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type VideoConverterValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<VideoConverterValues> = {}): VideoConverterValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<VideoConverterValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "video-converter" }, context())

describe("video-converter", () => {
  it("keeps the frozen format, quality and frame-rate fields", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.format).toMatchObject({
      type: "choice",
      default: "webm",
      options: [
        { value: "webm", label: "WebM" },
        { value: "mp4", label: "MP4" },
      ],
    })
    expect(meta.fields.quality).toMatchObject({ type: "choice", default: "medium" })
    expect(meta.fields.fps).toMatchObject({ type: "number", default: 30, min: 1, max: 60 })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("video")
    expect(meta.primaryAction).toBe("Convert")
    expect(meta.produces).toEqual({ type: "files", tokens: ["video"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("video-converter")
  })

  it("maps saved formats, qualities and frame rates", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("video-converter must map legacy options")
    expect(legacy({}, "video-converter")).toEqual({
      format: "webm",
      quality: "medium",
      fps: 30,
    })
    expect(legacy({ format: "MP4", quality: "low", fps: "24" }, "video-converter")).toEqual({
      format: "mp4",
      quality: "low",
      fps: 24,
    })
    expect(legacy({ format: "mov", quality: "best", fps: "0" }, "video-converter")).toEqual({
      format: "webm",
      quality: "medium",
      fps: 1,
    })
    expect(legacy({ format: "webm", quality: "high", fps: "99" }, "video-converter")).toEqual({
      format: "webm",
      quality: "high",
      fps: 60,
    })
  })

  it("returns a notice for a missing video", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not convert this video",
      body: "Choose a video to convert.",
    })
  })

  it("returns a notice for a non-video file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not convert this video",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not a video")
  })

  it("decodes the format choice", () => {
    expect(values({ format: "mp4", quality: "high", fps: 24 })).toMatchObject({
      format: "mp4",
      quality: "high",
      fps: 24,
    })
  })
})
