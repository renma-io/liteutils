import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type MuteVideoValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<MuteVideoValues> = {}): MuteVideoValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<MuteVideoValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "mute-video" }, context())

describe("mute-video", () => {
  it("keeps the frozen quality and frame-rate fields", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.quality).toMatchObject({
      type: "choice",
      default: "medium",
      options: [
        { value: "high", label: "High" },
        { value: "medium", label: "Medium" },
        { value: "low", label: "Low" },
      ],
    })
    expect(meta.fields.fps).toMatchObject({ type: "number", default: 30, min: 1, max: 60 })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("video")
    expect(meta.primaryAction).toBe("Mute")
    expect(meta.produces).toEqual({ type: "files", tokens: ["video"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("mute-video")
  })

  it("maps and clamps saved quality and frame rate", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("mute-video must map legacy options")
    expect(legacy({}, "mute-video")).toEqual({ quality: "medium", fps: 30 })
    expect(legacy({ quality: "high", fps: "24" }, "mute-video")).toEqual({
      quality: "high",
      fps: 24,
    })
    expect(legacy({ quality: "lossless", fps: "0" }, "mute-video")).toEqual({
      quality: "medium",
      fps: 1,
    })
    expect(legacy({ quality: "low", fps: "99" }, "mute-video")).toEqual({
      quality: "low",
      fps: 60,
    })
  })

  it("returns a notice for a missing video", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not mute this video",
      body: "Choose a video to mute.",
    })
  })

  it("returns a notice for a non-video file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not mute this video",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not a video")
  })

  it("decodes quality and frame rate values", () => {
    expect(values({ quality: "low", fps: 12 })).toMatchObject({ quality: "low", fps: 12 })
  })
})
