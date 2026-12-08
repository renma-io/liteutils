import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { analyzePcm, dbOf } from "./analysis.ts"
import type { PcmAudio } from "../_shared/media.ts"
import { context, textFile } from "../_shared/mediaFixtures.ts"

type InspectorValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<InspectorValues> = {}): InspectorValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const mono = (samples: ReadonlyArray<number>, sampleRate = 1000): PcmAudio => ({
  sampleRate,
  channels: [Float32Array.from(samples)],
  duration: samples.length / sampleRate,
})

describe("audio-inspector", () => {
  it("declares the read-only audio report and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({ tokens: ["audio"], multiple: false, min: 1, max: 1 })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.fields.silenceThreshold).toMatchObject({ default: -45, min: -80, max: -10 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["audio-inspector", "Audio Inspector", "media"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ silenceThreshold: -45, minSilence: 0.5 })
  })

  it("measures peak, RMS, DC offset and zero crossings", () => {
    const constant = analyzePcm(mono([0.5, 0.5, 0.5, 0.5]), -45, 0.1)
    expect(constant.peak).toBeCloseTo(0.5, 6)
    expect(constant.rms).toBeCloseTo(0.5, 6)
    expect(constant.dc).toBeCloseTo(0.5, 6)
    expect(constant.channelStats[0]?.zeroCrossings).toBe(0)
    expect(dbOf(constant.peak)).toBeCloseTo(-6.0206, 3)

    const alternating = analyzePcm(mono([0.5, -0.5, 0.5, -0.5]), -45, 0.1)
    expect(alternating.dc).toBeCloseTo(0, 6)
    expect(alternating.channelStats[0]?.zeroCrossings).toBe(3)
    expect(alternating.crest).toBeCloseTo(1, 6)
  })

  it("counts only qualifying silent runs across every channel", () => {
    const samples = [
      ...Array.from({ length: 200 }, () => 0.5),
      ...Array.from({ length: 500 }, () => 0),
      ...Array.from({ length: 300 }, () => 0.5),
    ]
    const analysis = analyzePcm(mono(samples), -45, 0.1)
    expect(analysis.silentRuns).toBe(1)
    expect(analysis.silentSeconds).toBeCloseTo(0.5, 6)
    expect(analysis.duration).toBeCloseTo(1, 6)

    const stereoQuietLeft: PcmAudio = {
      sampleRate: 1000,
      duration: 0.1,
      channels: [new Float32Array(100), Float32Array.from({ length: 100 }, () => 0.5)],
    }
    expect(analyzePcm(stereoQuietLeft, -45, 0.01).silentRuns).toBe(0)
  })

  it("reports a fully silent file without dividing by zero", () => {
    const analysis = analyzePcm(mono([0, 0, 0, 0]), -45, 0.001)
    expect(analysis.peak).toBe(0)
    expect(dbOf(analysis.peak)).toBe(-Infinity)
    expect(analysis.silentRuns).toBe(1)
    expect(analysis.silentSeconds).toBeCloseTo(0.004, 6)
  })

  it("returns a notice instead of throwing for missing or non-audio input", async () => {
    const empty = await definition.run(
      { files: [], values: values(), presetSlug: "audio-inspector" },
      context(),
    )
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("notes.txt", "not audio")],
        values: values(),
        presetSlug: "audio-inspector",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
