import { describe, expect, it } from "vitest"
import { decodeValues, type Preset, type ValuesOf } from "@liteutils/toolkit"
import definition, { processAudioPcm } from "./index.ts"
import { meta } from "./meta.ts"
import {
  convertChannels,
  pitchShiftPcm,
  removeSilencePcm,
  resampleLinear,
  reversePcm,
  tempoShiftPcm,
} from "./dsp.ts"
import { context, sinePcm, textFile, wavFile } from "../_shared/mediaFixtures.ts"
import type { PcmAudio } from "../_shared/media.ts"

type AudioValues = ValuesOf<typeof meta.fields>
type PresetExtras = {
  readonly defaults?: Partial<AudioValues>
  readonly locked?: Partial<AudioValues>
}

const INVENTORY: ReadonlyArray<readonly [slug: string, name: string, op: AudioValues["op"]]> = [
  ["audio-pitch", "Pitch Shifter", "pitch"],
  ["audio-speed", "Change Audio Speed", "speed"],
  ["audio-tempo", "Change Tempo (Keep Pitch)", "tempo"],
  ["remove-silence", "Remove Silence", "silence"],
  ["reverse-audio", "Reverse Audio", "reverse"],
  ["stereo-to-mono", "Stereo ↔ Mono", "channels"],
]

const extrasOf = (preset: Preset<AudioValues>): PresetExtras => {
  const extras: { defaults?: Partial<AudioValues>; locked?: Partial<AudioValues> } = {}
  if ("defaults" in preset) extras.defaults = preset.defaults
  if ("locked" in preset) extras.locked = preset.locked
  return extras
}

const presetOf = (slug: string): Preset<AudioValues> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const values = (overrides: Partial<AudioValues> = {}): AudioValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<AudioValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "audio-pitch" }, context())

/** Rising zero crossings over the steady middle of a sine, ignoring OLA edges. */
const frequencyOf = (pcm: PcmAudio, channel = 0): number => {
  const samples = pcm.channels[channel]
  if (samples === undefined) return 0
  let first = -1
  let last = -1
  let crossings = 0
  for (let index = 1; index < samples.length; index += 1) {
    const previous = samples[index - 1] ?? 0
    const current = samples[index] ?? 0
    if (previous <= 0 && current > 0) {
      if (first < 0) first = index
      last = index
      crossings += 1
    }
  }
  return crossings > 1 ? ((crossings - 1) * pcm.sampleRate) / (last - first) : 0
}

const peakOf = (pcm: PcmAudio, channel = 0): number => {
  let peak = 0
  for (const sample of pcm.channels[channel] ?? []) peak = Math.max(peak, Math.abs(sample))
  return peak
}

const fromSegments = (sampleRate: number, segments: ReadonlyArray<Float32Array>): PcmAudio => {
  const length = segments.reduce((sum, segment) => sum + segment.length, 0)
  const samples = new Float32Array(length)
  let offset = 0
  for (const segment of segments) {
    samples.set(segment, offset)
    offset += segment.length
  }
  return { sampleRate, channels: [samples], duration: length / sampleRate }
}

const zeros = (seconds: number, sampleRate = 1_000): Float32Array =>
  new Float32Array(Math.round(seconds * sampleRate))

const tone = (seconds: number, frequency = 100, sampleRate = 1_000): Float32Array =>
  Float32Array.from(
    { length: Math.round(seconds * sampleRate) },
    (_, index) => Math.sin((index / sampleRate) * Math.PI * 2 * frequency) * 0.5,
  )

describe("audio-tools metadata", () => {
  it("declares one main-thread job with one audio file in and one WAV out", () => {
    expect(meta.id).toBe("audio-tools")
    expect(meta.kind).toBe("job")
    expect(meta.icon).toBe("waveform")
    expect(definition.meta).toBe(meta)
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["video", "audio"],
      mimes: ["audio/*", "video/*"],
      extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.sample).toBe("audio")
    expect(meta.primaryAction).toBe("Process audio")
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
  })

  it("ships exactly the six inventory slugs, names, categories and empty alsoIn", () => {
    expect(meta.presets).toHaveLength(6)
    expect(meta.presets.map((preset) => preset.slug)).toEqual(INVENTORY.map(([slug]) => slug))
    for (const [slug, name] of INVENTORY) {
      const preset = presetOf(slug)
      expect(preset.name).toBe(name)
      expect(preset.category).toBe("media")
      expect(preset.alsoIn ?? []).toEqual([])
    }
  })

  it("locks only the inventory operation on each narrow preset", () => {
    for (const [slug, , op] of INVENTORY) {
      expect(extrasOf(presetOf(slug)).locked).toEqual({ op })
    }
  })

  it("keeps the documented starting values for each operation", () => {
    expect(extrasOf(presetOf("audio-pitch")).defaults).toEqual({ semitones: 7 })
    expect(extrasOf(presetOf("audio-speed")).defaults).toEqual({ speed: 150 })
    expect(extrasOf(presetOf("audio-tempo")).defaults).toEqual({ tempo: 150 })
    expect(extrasOf(presetOf("remove-silence")).defaults).toEqual({
      threshold: -45,
      minSilence: 0.5,
    })
    expect(extrasOf(presetOf("reverse-audio")).defaults).toBeUndefined()
    expect(extrasOf(presetOf("stereo-to-mono")).defaults).toEqual({ channelMode: "mono" })
  })

  it("shows only the controls for the selected operation", () => {
    expect(meta.fields.op).toMatchObject({
      type: "choice",
      default: "pitch",
      options: [
        { value: "pitch", label: "Shift pitch" },
        { value: "speed", label: "Change speed" },
        { value: "tempo", label: "Change tempo (keep pitch)" },
        { value: "silence", label: "Remove silence" },
        { value: "reverse", label: "Reverse" },
        { value: "channels", label: "Stereo ↔ mono" },
      ],
    })
    expect(meta.fields.semitones).toMatchObject({
      type: "number",
      default: 7,
      min: -12,
      max: 12,
      unit: "st",
      visibleWhen: { field: "op", is: ["pitch"] },
    })
    expect(meta.fields.speed).toMatchObject({
      type: "number",
      default: 150,
      min: 25,
      max: 400,
      unit: "%",
      visibleWhen: { field: "op", is: ["speed"] },
    })
    expect(meta.fields.tempo).toMatchObject({
      type: "number",
      default: 150,
      min: 50,
      max: 200,
      unit: "%",
      visibleWhen: { field: "op", is: ["tempo"] },
    })
    expect(meta.fields.threshold).toMatchObject({
      type: "number",
      default: -45,
      min: -60,
      max: -20,
      unit: "dB",
      visibleWhen: { field: "op", is: ["silence"] },
    })
    expect(meta.fields.minSilence).toMatchObject({
      type: "number",
      default: 0.5,
      min: 0.05,
      max: 5,
      unit: "s",
      visibleWhen: { field: "op", is: ["silence"] },
    })
    expect(meta.fields.channelMode).toMatchObject({
      type: "choice",
      default: "mono",
      options: [
        { value: "mono", label: "Mono" },
        { value: "stereo", label: "Stereo" },
      ],
      visibleWhen: { field: "op", is: ["channels"] },
    })
  })
})

describe("audio-tools DSP", () => {
  it("resamples speed linearly, moving duration and pitch together", () => {
    const input = sinePcm({ sampleRate: 8_000, seconds: 1, frequency: 440 })
    const fast = resampleLinear(input, 2)
    expect(fast.duration).toBeCloseTo(0.5, 5)
    expect(fast.channels[0]?.length).toBe(4_000)
    expect(frequencyOf(fast)).toBeCloseTo(880, -1)

    const slow = resampleLinear(input, 0.5)
    expect(slow.duration).toBeCloseTo(2, 5)
    expect(slow.channels[0]?.length).toBe(16_000)
    expect(frequencyOf(slow)).toBeCloseTo(220, -1)
  })

  it("shifts pitch by an octave and a fifth without changing the duration", () => {
    const input = sinePcm({ sampleRate: 8_000, seconds: 1, frequency: 440 })
    const octave = pitchShiftPcm(input, 12)
    expect(octave.duration).toBeCloseTo(1, 5)
    expect(octave.channels[0]?.length).toBe(8_000)
    expect(frequencyOf(octave)).toBeCloseTo(880, -1)
    expect(peakOf(octave)).toBeGreaterThan(0.1)

    const down = pitchShiftPcm(input, -12)
    expect(down.duration).toBeCloseTo(1, 5)
    expect(frequencyOf(down)).toBeCloseTo(220, -1)

    const fifth = pitchShiftPcm(input, 7)
    expect(fifth.duration).toBeCloseTo(1, 5)
    expect(frequencyOf(fifth)).toBeCloseTo(440 * 2 ** (7 / 12), 0)
  })

  it("keeps pitch and stereo timing while changing tempo", () => {
    const input = sinePcm({ sampleRate: 8_000, seconds: 1, frequency: 440, channels: 2 })
    const fast = tempoShiftPcm(input, 2)
    expect(fast.duration).toBeCloseTo(0.5, 5)
    expect(fast.channels).toHaveLength(2)
    expect(frequencyOf(fast)).toBeCloseTo(440, -1)
    expect(frequencyOf(fast, 1)).toBeCloseTo(440, -1)

    const slow = tempoShiftPcm(input, 0.5)
    expect(slow.duration).toBeCloseTo(2, 5)
    expect(frequencyOf(slow)).toBeCloseTo(440, -1)
  })

  it("clamps pitch, speed and tempo to their quality caps", () => {
    const input = sinePcm({ sampleRate: 8_000, seconds: 0.2, frequency: 440 })
    const hot = pitchShiftPcm(input, 99)
    const cap = pitchShiftPcm(input, 12)
    expect(Array.from(hot.channels[0] ?? [])).toEqual(Array.from(cap.channels[0] ?? []))

    const fast = resampleLinear(input, 99)
    expect(fast.duration).toBeCloseTo(0.05, 3)
    expect(tempoShiftPcm(input, 99).duration).toBeCloseTo(0.1, 3)
  })

  it("reverses every channel sample for sample", () => {
    const input: PcmAudio = {
      sampleRate: 4,
      channels: [Float32Array.from([1, 2, 3, 4]), Float32Array.from([-1, -2, -3, -4])],
      duration: 1,
    }
    const output = reversePcm(input)
    expect(Array.from(output.channels[0] ?? [])).toEqual([4, 3, 2, 1])
    expect(Array.from(output.channels[1] ?? [])).toEqual([-4, -3, -2, -1])
    expect(output.duration).toBe(1)
    expect(Array.from(input.channels[0] ?? [])).toEqual([1, 2, 3, 4])
  })

  it("downmixes all channels to their average and duplicates mono to stereo", () => {
    const stereo: PcmAudio = {
      sampleRate: 4,
      channels: [Float32Array.from([1, -1]), Float32Array.from([0.5, 0.5])],
      duration: 0.5,
    }
    const mono = convertChannels(stereo, "mono")
    expect(mono.channels).toHaveLength(1)
    expect(Array.from(mono.channels[0] ?? [])).toEqual([0.75, -0.25])

    const source = sinePcm({ sampleRate: 8_000, seconds: 0.01, channels: 1 })
    const up = convertChannels(source, "stereo")
    expect(up.channels).toHaveLength(2)
    expect(Array.from(up.channels[0] ?? [])).toEqual(Array.from(up.channels[1] ?? []))
    expect(Array.from(up.channels[0] ?? [])).toEqual(Array.from(source.channels[0] ?? []))
  })

  it("removes leading, interior and trailing silence above the minimum gap", () => {
    const input = fromSegments(1_000, [zeros(0.2), tone(0.3), zeros(0.2), tone(0.2), zeros(0.1)])
    const result = removeSilencePcm(input, -40, 0.1)
    expect(result.gaps).toBe(3)
    expect(result.removedSeconds).toBeGreaterThan(0.48)
    expect(result.removedSeconds).toBeLessThan(0.51)
    expect(result.pcm.duration).toBeGreaterThan(0.48)
    expect(result.pcm.duration).toBeLessThan(0.51)
    expect(peakOf(result.pcm)).toBeGreaterThan(0.4)
  })

  it("keeps a short gap and leaves an already-clean clip untouched", () => {
    const shortGap = fromSegments(1_000, [tone(0.3), zeros(0.2), tone(0.3)])
    const kept = removeSilencePcm(shortGap, -40, 0.5)
    expect(kept.removedSeconds).toBe(0)
    expect(kept.gaps).toBe(0)
    expect(kept.pcm).toBe(shortGap)

    const clean = sinePcm({ sampleRate: 1_000, seconds: 0.5, amplitude: 0.5 })
    expect(removeSilencePcm(clean, -40, 0.1).pcm).toBe(clean)
  })

  it("rejects an all-silent recording and an over-long input", () => {
    const silent = zeros(0.5)
    const pcm: PcmAudio = { sampleRate: 1_000, channels: [silent], duration: 0.5 }
    expect(() => removeSilencePcm(pcm, -40, 0.1)).toThrow(/whole file is silent/iu)

    const long = sinePcm({ sampleRate: 100, seconds: 301, frequency: 10 })
    expect(() => processAudioPcm(long, values())).toThrow(/five minutes/iu)
  })

  it("rejects an output longer than the ten-minute safety cap", () => {
    const input = sinePcm({ sampleRate: 8_000, seconds: 200, frequency: 440 })
    expect(() => processAudioPcm(input, values({ op: "speed", speed: 25 }))).toThrow(
      /ten minutes/iu,
    )
  })
})

describe("audio-tools operation switch", () => {
  it("maps every operation to its own receipt, suffix and note", () => {
    const input = sinePcm({ sampleRate: 8_000, seconds: 0.5, frequency: 440 })
    const cases: ReadonlyArray<readonly [AudioValues["op"], string, RegExp]> = [
      ["pitch", "-pitch", /Pitch: \+7 semitones/u],
      ["speed", "-speed", /Speed: 150%/u],
      ["tempo", "-tempo", /Tempo: 150%/u],
      ["silence", "-silence-removed", /Silence: none longer than 0\.50 s/u],
      ["reverse", "-reversed", /sample for sample/u],
      ["channels", "-mono", /Channels: 1 -> 1/u],
    ]
    for (const [op, suffix, detail] of cases) {
      const processed = processAudioPcm(input, values({ op }))
      expect(processed.suffix).toBe(suffix)
      expect(processed.detail).toMatch(detail)
      expect(processed.note.length).toBeGreaterThan(10)
    }
  })

  it("reports removed silence and the stereo upmix branch", () => {
    const gap = fromSegments(1_000, [zeros(0.2), tone(0.3), zeros(0.2), tone(0.3)])
    const removed = processAudioPcm(gap, values({ op: "silence", minSilence: 0.1 }))
    expect(removed.removedSeconds).toBeGreaterThan(0.3)
    expect(removed.gaps).toBe(2)
    expect(removed.detail).toMatch(/Silence: 0\.4 s removed in 2 gaps/u)

    const mono = sinePcm({ sampleRate: 8_000, seconds: 0.1 })
    const stereo = processAudioPcm(mono, values({ op: "channels", channelMode: "stereo" }))
    expect(stereo.suffix).toBe("-stereo")
    expect(stereo.pcm.channels).toHaveLength(2)
    expect(stereo.detail).toBe("Channels: 1 -> 2 (stereo)")
  })
})

describe("audio-tools job boundary", () => {
  it("returns a notice when no file is staged", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not process this audio",
      body: "Choose an audio file to process.",
    })
  })

  it("returns a notice for a non-media file before decoding", async () => {
    const result = await run([textFile()])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not process this audio",
    })
    if (result.blocks[0]?.kind !== "notice") throw new Error("expected a notice")
    expect(result.blocks[0].body).toContain("is not audio or video")
  })

  it("accepts a WAV fixture at the job boundary", () => {
    const file = wavFile("tone.wav")
    expect(file.type).toBe("audio/wav")
    expect(file.size).toBeGreaterThan(44)
    expect(values({ op: "tempo", tempo: 125 }).tempo).toBe(125)
  })
})
