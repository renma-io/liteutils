import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type NormalizeAudioValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<NormalizeAudioValues> = {}): NormalizeAudioValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<NormalizeAudioValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "normalize-audio" }, context())

describe("normalize-audio", () => {
  it("keeps the frozen target-peak field and media accept surface", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.fields.targetPeak).toMatchObject({
      type: "number",
      default: -1,
      min: -60,
      max: 0,
      step: 0.5,
      unit: "dB",
    })
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.sample).toBe("audio")
    expect(meta.primaryAction).toBe("Normalize")
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("normalize-audio")
  })

  it("maps and clamps saved target peaks", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("normalize-audio must map legacy options")
    expect(legacy({}, "normalize-audio")).toEqual({ targetPeak: -1 })
    expect(legacy({ targetPeak: "-3.5" }, "normalize-audio")).toEqual({ targetPeak: -3.5 })
    expect(legacy({ targetPeak: "-90" }, "normalize-audio")).toEqual({ targetPeak: -60 })
    expect(legacy({ targetPeak: "6" }, "normalize-audio")).toEqual({ targetPeak: 0 })
    expect(legacy({ targetPeak: "loud" }, "normalize-audio")).toEqual({ targetPeak: -1 })
  })

  it("returns a notice for a missing file", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not normalize this audio",
      body: "Choose an audio file to normalize.",
    })
  })

  it("returns a notice for a non-media file", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not normalize this audio",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not audio or video")
  })

  it("decodes the field into a number", () => {
    expect(values({ targetPeak: -0.5 }).targetPeak).toBe(-0.5)
    expect(values().targetPeak).toBe(-1)
  })
})
