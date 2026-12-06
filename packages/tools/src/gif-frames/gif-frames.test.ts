import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type GifFramesValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<GifFramesValues> = {}): GifFramesValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<GifFramesValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "gif-frames" }, context())

describe("gif-frames", () => {
  it("keeps the frame cap and video frame-rate fields", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.maxFrames).toMatchObject({
      type: "number",
      default: 120,
      min: 1,
      max: 600,
    })
    expect(meta.fields.fps).toMatchObject({ type: "number", default: 2, min: 1, max: 15 })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("video")
    expect(meta.primaryAction).toBe("Extract frames")
    expect(meta.produces).toEqual({ type: "files", tokens: ["zip"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("gif-frames")
  })

  it("maps and clamps saved frame settings", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("gif-frames must map legacy options")
    expect(legacy({}, "gif-frames")).toEqual({ maxFrames: 120, fps: 2 })
    expect(legacy({ maxFrames: "60", fps: "5" }, "gif-frames")).toEqual({
      maxFrames: 60,
      fps: 5,
    })
    expect(legacy({ maxFrames: "0", fps: "99" }, "gif-frames")).toEqual({
      maxFrames: 1,
      fps: 15,
    })
    expect(legacy({ maxFrames: "9999", fps: "0" }, "gif-frames")).toEqual({
      maxFrames: 600,
      fps: 1,
    })
  })

  it("returns a notice for a missing file", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not extract these frames",
      body: "Choose an animated GIF or a short video.",
    })
  })

  it("returns a notice for a file that is neither a GIF nor video", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not extract these frames",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is neither a GIF nor a video")
  })

  it("decodes the frame settings", () => {
    expect(values({ maxFrames: 30, fps: 6 })).toMatchObject({ maxFrames: 30, fps: 6 })
  })
})
