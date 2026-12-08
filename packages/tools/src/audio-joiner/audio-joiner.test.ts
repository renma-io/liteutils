import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { joinPcm } from "./join.ts"
import type { PcmAudio } from "../_shared/media.ts"
import { context, sinePcm, textFile } from "../_shared/mediaFixtures.ts"

type JoinerValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<JoinerValues> = {}): JoinerValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const mono = (samples: ReadonlyArray<number>, sampleRate = 1000): PcmAudio => ({
  sampleRate,
  channels: [Float32Array.from(samples)],
  duration: samples.length / sampleRate,
})

describe("audio-joiner", () => {
  it("declares the multi-audio job and its preset", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toMatchObject({
      tokens: ["audio"],
      multiple: true,
      min: 2,
      max: 20,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    expect(meta.fields.gap).toMatchObject({ default: 0, min: 0, max: 10 })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["audio-joiner", "Audio Joiner", "media"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
  })

  it("decodes the preset defaults", () => {
    expect(values()).toEqual({ gap: 0, normalize: false, outputName: "joined.wav" })
  })

  it("joins in order and inserts an exact silent gap", () => {
    const joined = joinPcm([mono([0.1, 0.1]), mono([0.2, 0.2])], 0.1, false)
    expect(joined.pcm.sampleRate).toBe(1000)
    expect(joined.pcm.duration).toBeCloseTo(0.104, 6)
    const output = joined.pcm.channels[0]!
    expect(output[0]).toBeCloseTo(0.1, 5)
    expect(output[1]).toBeCloseTo(0.1, 5)
    expect(output.slice(2, 102).every((value) => value === 0)).toBe(true)
    expect(output[102]).toBeCloseTo(0.2, 5)
    expect(output[103]).toBeCloseTo(0.2, 5)
    expect(joined.gapSeconds).toBeCloseTo(0.1, 6)
  })

  it("normalises the joined peak to −1 dBFS once", () => {
    const joined = joinPcm([mono([0.2, -0.2])], 0, true)
    const peak = Math.max(...joined.pcm.channels[0]!)
    expect(peak).toBeCloseTo(10 ** (-1 / 20), 4)
    expect(joined.gainDb).toBeGreaterThan(0)

    const untouched = joinPcm([mono([0.2, -0.2])], 0, false)
    expect(Math.max(...untouched.pcm.channels[0]!)).toBeCloseTo(0.2, 6)
  })

  it("folds a mono track into stereo when any input is stereo", () => {
    const joined = joinPcm(
      [sinePcm({ seconds: 0.01, channels: 1 }), sinePcm({ seconds: 0.01, channels: 2 })],
      0,
      false,
    )
    expect(joined.channels).toBe(2)
    expect(joined.pcm.channels).toHaveLength(2)
    expect(joined.pcm.channels[1]!.slice(0, 5)).toEqual(joined.pcm.channels[0]!.slice(0, 5))
  })

  it("returns a notice instead of throwing for fewer than two or non-audio files", async () => {
    const single = await definition.run(
      { files: [textFile("one.txt", "one")], values: values(), presetSlug: "audio-joiner" },
      context(),
    )
    expect(single.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const wrong = await definition.run(
      {
        files: [textFile("a.txt", "a"), textFile("b.txt", "b")],
        values: values(),
        presetSlug: "audio-joiner",
      },
      context(),
    )
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
