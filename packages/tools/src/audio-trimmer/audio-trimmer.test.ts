import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { applyGainAndFades, waveformPeaks } from "./trim.ts"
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
    expect(meta.fields.fadeIn).toMatchObject({ default: 0, min: 0, max: 60, step: 0.1 })
    expect(meta.fields.fadeOut).toMatchObject({ default: 0, min: 0, max: 60, step: 0.1 })
    expect(meta.fields.volume).toMatchObject({ default: 100, min: 0, max: 200 })
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "audio-trimmer",
      "audio-fade",
      "audio-volume",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Audio Trimmer",
      "Audio Fade In / Out",
      "Change Audio Volume",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["trim", "fade", "volume"])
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
    expect(legacy({ start: "-3", end: "8.5" }, "audio-trimmer")).toEqual({
      mode: "trim",
      start: 0,
      end: 8.5,
      fadeIn: 0,
      fadeOut: 0,
      volume: 100,
    })
    expect(legacy({ start: "2", end: "0" }, "audio-trimmer")).toEqual({
      mode: "trim",
      start: 2,
      end: 0,
      fadeIn: 0,
      fadeOut: 0,
      volume: 100,
    })
    expect(
      legacy(
        { mode: "fade", start: "1", end: "2", fadeIn: "0.5", fadeOut: "9", volume: "400" },
        "audio-fade",
      ),
    ).toEqual({ mode: "fade", start: 1, end: 2, fadeIn: 0.5, fadeOut: 9, volume: 200 })
  })

  it("applies a neutral edit without copying the samples", () => {
    const pcm = sinePcm({ seconds: 0.1, amplitude: 0.5 })
    const edited = applyGainAndFades(pcm, { start: 0, end: 0 })
    expect(edited.pcm).toBe(pcm)
    expect(edited).toMatchObject({ fadeIn: 0, fadeOut: 0, volume: 100 })
  })

  it("fades the edges, changes the level and clips peaks", () => {
    const pcm = sinePcm({ seconds: 0.1, amplitude: 0.5 })
    const faded = applyGainAndFades(pcm, { start: 0, end: 0, fadeIn: 0.05, fadeOut: 0.05 })
    const channel = faded.pcm.channels[0]
    if (channel === undefined) throw new Error("the fixture has no channel")
    expect(channel[0]).toBeCloseTo(0, 5)
    expect(channel[channel.length - 1]).toBeCloseTo(0, 5)
    expect(Math.max(...channel)).toBeGreaterThan(0.4)

    const quiet = applyGainAndFades(pcm, { start: 0, end: 0, volume: 50 })
    const quietChannel = quiet.pcm.channels[0]
    if (quietChannel === undefined) throw new Error("the fixture has no channel")
    expect(Math.max(...quietChannel)).toBeLessThanOrEqual(0.251)
    expect(quiet.volume).toBe(50)

    const silent = applyGainAndFades(pcm, { start: 0, end: 0, volume: 0 })
    expect(silent.pcm.channels[0]?.every((value) => value === 0)).toBe(true)

    const clamped = applyGainAndFades(pcm, { start: 0, end: 0, fadeIn: 5, fadeOut: 5 })
    expect(clamped.fadeIn).toBeCloseTo(0.1, 5)
    expect(clamped.fadeOut).toBeCloseTo(0.1, 5)
  })

  it("decodes the new preset defaults", () => {
    expect(values({ mode: "fade", fadeIn: 1, fadeOut: 1 })).toMatchObject({
      mode: "fade",
      start: 0.2,
      end: 1.2,
      fadeIn: 1,
      fadeOut: 1,
      volume: 100,
    })
    expect(values({ mode: "volume", volume: 150 })).toMatchObject({
      mode: "volume",
      volume: 150,
    })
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
