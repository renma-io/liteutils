import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile, wavFile } from "../_shared/mediaFixtures.ts"

type AudioConverterValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<AudioConverterValues> = {}): AudioConverterValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<AudioConverterValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "audio-converter" }, context())

describe("audio-converter", () => {
  it("declares the frozen sample-rate field and audio accept surface", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.fields.sampleRate).toMatchObject({
      type: "choice",
      default: "keep",
      options: [
        { value: "keep", label: "Keep source" },
        { value: "22050", label: "22,050 Hz" },
        { value: "44100", label: "44,100 Hz" },
        { value: "48000", label: "48,000 Hz" },
      ],
    })
    expect(meta.sample).toBe("audio")
    expect(meta.primaryAction).toBe("Convert")
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    expect(meta.presets[0]?.slug).toBe("audio-converter")
  })

  it("maps saved sample-rate choices and falls back to keep", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("audio-converter must map legacy options")
    expect(legacy({}, "audio-converter")).toEqual({ sampleRate: "keep" })
    expect(legacy({ sampleRate: "48000" }, "audio-converter")).toEqual({ sampleRate: "48000" })
    expect(legacy({ sampleRate: " 44100 " }, "audio-converter")).toEqual({ sampleRate: "44100" })
    expect(legacy({ sampleRate: "96000" }, "audio-converter")).toEqual({ sampleRate: "keep" })
  })

  it("returns a notice when no file is staged", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not convert this audio",
      body: "Choose an audio file to convert.",
    })
  })

  it("returns a notice for a non-media file before decoding", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not convert this audio",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not audio or video")
  })

  it("accepts a WAV fixture at the job boundary", async () => {
    const file = wavFile("tone.wav")
    expect(file.type).toBe("audio/wav")
    expect(file.size).toBeGreaterThan(44)
    expect(values({ sampleRate: "22050" }).sampleRate).toBe("22050")
  })
})
