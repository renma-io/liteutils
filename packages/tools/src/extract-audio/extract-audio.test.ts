import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type ExtractAudioValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ExtractAudioValues> = {}): ExtractAudioValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<ExtractAudioValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "extract-audio" }, context())

describe("extract-audio", () => {
  it("keeps the frozen start and end fields and media accept surface", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.start).toMatchObject({ type: "number", default: 0, min: 0, step: 0.1 })
    expect(meta.fields.end).toMatchObject({ type: "number", default: 0, min: 0, step: 0.1 })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("audio")
    expect(meta.primaryAction).toBe("Extract")
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("extract-audio")
  })

  it("maps saved ranges and clamps negative values", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("extract-audio must map legacy options")
    expect(legacy({}, "extract-audio")).toEqual({ start: 0, end: 0 })
    expect(legacy({ start: "0.2", end: "1.4" }, "extract-audio")).toEqual({ start: 0.2, end: 1.4 })
    expect(legacy({ start: "-1", end: "-2" }, "extract-audio")).toEqual({ start: 0, end: 0 })
    expect(legacy({ start: "later", end: "" }, "extract-audio")).toEqual({ start: 0, end: 0 })
  })

  it("returns a notice for a missing file", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not extract audio from this file",
      body: "Choose a video with a soundtrack.",
    })
  })

  it("returns a notice for a non-media file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not extract audio from this file",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not audio or video")
  })

  it("decodes range values as numbers", () => {
    expect(values({ start: 0.5, end: 1.5 })).toMatchObject({ start: 0.5, end: 1.5 })
  })
})
