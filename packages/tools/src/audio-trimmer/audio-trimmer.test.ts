import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { waveformPeaks } from "./trim.ts"
import { context, sinePcm, textFile } from "../_shared/mediaFixtures.ts"

const values = (overrides: Record<string, unknown> = {}) => {
  const decoded = decodeValues(meta.fields, { start: 0.2, end: 1.2, ...overrides })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

describe("audio-trimmer", () => {
  it("declares the frozen fields and a main-thread batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.icon).toBe("waveform")
    expect(meta.sample).toBe("audio")
    expect(meta.accepts).toEqual({
      tokens: ["audio", "video"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    expect(meta.presets[0]).toMatchObject({
      slug: "audio-trimmer",
      name: "Audio Trimmer",
      description: "Cut a section of audio and save it as WAV.",
    })
    expect(meta.fields.start).toMatchObject({ default: 0, min: 0, step: 0.1 })
    expect(meta.fields.end).toMatchObject({ default: 0, min: 0, step: 0.1 })
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("builds a peak envelope from the decoded channels", () => {
    const pcm = sinePcm({ seconds: 0.2, amplitude: 0.5 })
    const peaks = waveformPeaks(pcm, 8)
    expect(peaks).toHaveLength(8)
    expect(peaks.every((peak) => peak > 0.2 && peak <= 1)).toBe(true)
    expect(waveformPeaks({ sampleRate: 8_000, channels: [], duration: 0 }, 4)).toEqual([0, 0, 0, 0])
  })

  it("maps the legacy start and end without a migration", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("audio-trimmer must map legacy options")
    expect(legacy({ start: "-3", end: "8.5" }, "audio-trimmer")).toEqual({ start: 0, end: 8.5 })
    expect(legacy({ start: "2", end: "0" }, "audio-trimmer")).toEqual({ start: 2, end: 0 })
  })

  it("rejects missing and non-media files before decoding", async () => {
    const batch = definition.batch
    if (batch === undefined) throw new Error("audio-trimmer must have a batch")
    await expect(
      batch.run({ files: [], values: values(), presetSlug: "audio-trimmer" }, context()),
    ).rejects.toThrow("Choose an audio file to trim.")
    await expect(
      batch.run({ files: [textFile()], values: values(), presetSlug: "audio-trimmer" }, context()),
    ).rejects.toThrow("is not audio or video this tool can read")
  })
})
