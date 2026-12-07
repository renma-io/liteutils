import { describe, expect, it } from "vitest"
import { decodeValues, type FileBlock } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/mediaFixtures.ts"
import {
  MAX_DTMF_DIGITS,
  MAX_FRAMES,
  checkFrameBudget,
  createSeededRandom,
  dtmfFrequencies,
  frameCountFor,
  metronomeSeconds,
  normalizeDtmfDigits,
  sweepFrequencyAt,
  synthesize,
  waveformSample,
  type ToneValues,
} from "./synth.ts"

const bestPeak = (samples: Float32Array): number => {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  return peak
}

const zeroCrossingFrequency = (samples: Float32Array, sampleRate: number): number => {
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
  return crossings > 1 ? ((crossings - 1) * sampleRate) / (last - first) : 0
}

const goertzel = (samples: Float32Array, sampleRate: number, frequency: number): number => {
  const coefficient = 2 * Math.cos((2 * Math.PI * frequency) / sampleRate)
  let previous = 0
  let beforePrevious = 0
  for (const sample of samples) {
    const current = sample + coefficient * previous - beforePrevious
    beforePrevious = previous
    previous = current
  }
  const power =
    previous * previous + beforePrevious * beforePrevious - coefficient * previous * beforePrevious
  return (Math.sqrt(power) / samples.length) * 2
}

interface WavHeader {
  readonly riff: string
  readonly wave: string
  readonly channels: number
  readonly sampleRate: number
  readonly bitsPerSample: number
  readonly dataSize: number
  readonly frames: number
}

const wavHeaderOf = (bytes: Uint8Array): WavHeader => {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const text = (offset: number, length: number): string =>
    String.fromCharCode(...bytes.subarray(offset, offset + length))
  const channels = view.getUint16(22, true)
  const dataSize = view.getUint32(40, true)
  return {
    riff: text(0, 4),
    wave: text(8, 4),
    channels,
    sampleRate: view.getUint32(24, true),
    bitsPerSample: view.getUint16(34, true),
    dataSize,
    frames: dataSize / (channels * 2),
  }
}

const decodeWavBytes = (bytes: Uint8Array) => {
  const header = wavHeaderOf(bytes)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const samples = new Float32Array(header.frames)
  for (let index = 0; index < header.frames; index += 1) {
    const offset = 44 + index * header.channels * 2
    samples[index] = view.getInt16(offset, true) / 32_768
  }
  return { ...header, samples }
}

type TonePresetSlug =
  | "binaural-beats"
  | "dtmf-generator"
  | "frequency-sweep"
  | "metronome"
  | "noise-generator"
  | "tone-generator"

const presetOf = (slug: TonePresetSlug) => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const valuesFor = (slug: TonePresetSlug, overrides: Partial<ToneValues> = {}): ToneValues => {
  const preset = presetOf(slug)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults, preset.locked, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (slug: TonePresetSlug, overrides: Partial<ToneValues> = {}) =>
  definition.run(
    { files: [], values: valuesFor(slug, overrides), presetSlug: slug },
    context(),
  )

const fileOf = (result: Awaited<ReturnType<typeof run>>): FileBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

const wavBytesOf = async (result: Awaited<ReturnType<typeof run>>): Promise<Uint8Array> => {
  const block = fileOf(result)
  return new Uint8Array(await block.data.arrayBuffer())
}

const samplesOf = (pcm: { channels: ReadonlyArray<Float32Array> }, channel = 0): Float32Array => {
  const samples = pcm.channels[channel]
  if (samples === undefined) throw new Error(`Missing channel ${channel}`)
  return samples
}

describe("tone-generator metadata", () => {
  it("declares one worker job with no file input and one WAV output", () => {
    expect(meta.id).toBe("tone-generator")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: [],
      mimes: [],
      extensions: [],
      multiple: false,
      min: 0,
      max: 0,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["audio"], arity: "one" })
    expect(meta.primaryAction).toBe("Generate audio")
    expect("sample" in meta).toBe(false)
  })

  it("declares the exact six inventory presets, categories and locks", () => {
    const rows = meta.presets.map((preset) => ({
      slug: preset.slug,
      name: preset.name,
      category: preset.category,
      alsoIn: preset.alsoIn,
      locked: preset.locked,
    }))
    expect(rows).toEqual([
      {
        slug: "binaural-beats",
        name: "Binaural Beats",
        category: "media",
        alsoIn: [],
        locked: { mode: "binaural" },
      },
      {
        slug: "dtmf-generator",
        name: "DTMF Tone Generator",
        category: "media",
        alsoIn: [],
        locked: { mode: "dtmf" },
      },
      {
        slug: "frequency-sweep",
        name: "Frequency Sweep",
        category: "media",
        alsoIn: [],
        locked: { mode: "sweep" },
      },
      {
        slug: "metronome",
        name: "Metronome",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "metronome" },
      },
      {
        slug: "noise-generator",
        name: "White / Pink / Brown Noise",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "noise" },
      },
      {
        slug: "tone-generator",
        name: "Tone Generator",
        category: "utilities",
        alsoIn: [],
        locked: { mode: "tone" },
      },
    ])
  })

  it("decodes every preset's defaults and hides the other modes' controls", () => {
    for (const preset of meta.presets) {
      const values = valuesFor(preset.slug as TonePresetSlug)
      expect(values.mode).toBe((preset.locked as { mode: string }).mode)
      expect(values.sampleRate).toMatch(/^(8000|16000|22050|32000|44100|48000)$/u)
    }
    expect(meta.fields["duration"]?.visibleWhen).toEqual({
      field: "mode",
      is: ["tone", "binaural", "sweep", "noise"],
    })
    expect(meta.fields["digits"]?.visibleWhen).toEqual({ field: "mode", is: ["dtmf"] })
    expect(meta.fields["seed"]?.visibleWhen).toEqual({ field: "mode", is: ["noise"] })
  })
})

describe("tone-generator presets", () => {
  const expectedFiles: Readonly<Record<TonePresetSlug, string>> = {
    "binaural-beats": "binaural-200hz-10hz.wav",
    "dtmf-generator": "dtmf-5551234.wav",
    "frequency-sweep": "sweep-100hz-10000hz.wav",
    metronome: "metronome-120bpm.wav",
    "noise-generator": "noise-white-seed-1.wav",
    "tone-generator": "tone-440hz.wav",
  }

  it("runs all six presets and writes a valid 16-bit PCM WAV each time", async () => {
    for (const preset of meta.presets) {
      const slug = preset.slug as TonePresetSlug
      const result = await run(slug)
      const block = fileOf(result)
      expect(block.name).toBe(expectedFiles[slug])
      expect(block.mime).toBe("audio/wav")
      expect(result.primaryText).toContain("Generated")
      const bytes = await wavBytesOf(result)
      const header = wavHeaderOf(bytes)
      expect(header.riff).toBe("RIFF")
      expect(header.wave).toBe("WAVE")
      expect(header.bitsPerSample).toBe(16)
      expect(header.sampleRate).toBeGreaterThanOrEqual(8_000)
      expect(header.frames).toBeGreaterThan(0)
      expect(header.channels).toBe(slug === "binaural-beats" || slug === "noise-generator" ? 2 : 1)
    }
  })

  it("generates a pure 440 Hz mono sine with an exact 2-second length", async () => {
    const values = valuesFor("tone-generator", {
      frequency: 440,
      duration: 2,
      sampleRate: "8000",
      volume: 100,
      waveform: "sine",
    })
    const generated = synthesize(values)
    expect(generated.pcm.channels).toHaveLength(1)
    expect(samplesOf(generated.pcm)).toHaveLength(16_000)
    expect(generated.pcm.duration).toBe(2)
    expect(samplesOf(generated.pcm)[0]).toBe(0)
    expect(bestPeak(samplesOf(generated.pcm))).toBeGreaterThan(0.99)
    expect(zeroCrossingFrequency(samplesOf(generated.pcm), 8_000)).toBeCloseTo(440, -1)

    const bytes = await wavBytesOf(await run("tone-generator", {
      frequency: 440,
      duration: 2,
      sampleRate: "8000",
      volume: 100,
    }))
    const decoded = decodeWavBytes(bytes)
    expect(decoded.frames).toBe(16_000)
    expect(decoded.channels).toBe(1)
    expect(decoded.sampleRate).toBe(8_000)
    expect(decoded.samples[0]).toBe(0)
    expect(bestPeak(decoded.samples)).toBeGreaterThan(0.9)
  })

  it("normalises the four waveform shapes and keeps them bounded", () => {
    expect(waveformSample(0, "sine")).toBeCloseTo(0, 8)
    expect(waveformSample(Math.PI / 2, "sine")).toBeCloseTo(1, 8)
    expect(waveformSample(0.1, "square")).toBe(1)
    expect(waveformSample(-0.1, "square")).toBe(-1)
    expect(waveformSample(0, "triangle")).toBeCloseTo(0, 8)
    expect(waveformSample(Math.PI / 2, "triangle")).toBeCloseTo(1, 8)
    expect(waveformSample(0, "sawtooth")).toBeCloseTo(0, 8)
    expect(waveformSample(Math.PI / 2, "sawtooth")).toBeCloseTo(0.5, 8)
    for (const waveform of ["sine", "square", "triangle", "sawtooth"] as const) {
      for (let phase = -6; phase <= 6; phase += 0.05) {
        expect(Math.abs(waveformSample(phase, waveform))).toBeLessThanOrEqual(1.000_001)
      }
    }
  })

  it("puts the carrier in the left ear and carrier + beat in the right", () => {
    const generated = synthesize(
      valuesFor("binaural-beats", {
        carrier: 200,
        beat: 10,
        duration: 1,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    expect(generated.pcm.channels).toHaveLength(2)
    expect(samplesOf(generated.pcm, 0)).toHaveLength(8_000)
    expect(samplesOf(generated.pcm, 1)).toHaveLength(8_000)
    expect(samplesOf(generated.pcm, 0)[0]).toBe(0)
    expect(samplesOf(generated.pcm, 1)[0]).toBe(0)
    expect(zeroCrossingFrequency(samplesOf(generated.pcm, 0), 8_000)).toBeCloseTo(200, -1)
    expect(zeroCrossingFrequency(samplesOf(generated.pcm, 1), 8_000)).toBeCloseTo(210, -1)
  })

  it("uses the standard DTMF matrix for every key", () => {
    expect(dtmfFrequencies("1")).toEqual([697, 1_209])
    expect(dtmfFrequencies("2")).toEqual([697, 1_336])
    expect(dtmfFrequencies("3")).toEqual([697, 1_477])
    expect(dtmfFrequencies("A")).toEqual([697, 1_633])
    expect(dtmfFrequencies("4")).toEqual([770, 1_209])
    expect(dtmfFrequencies("5")).toEqual([770, 1_336])
    expect(dtmfFrequencies("6")).toEqual([770, 1_477])
    expect(dtmfFrequencies("B")).toEqual([770, 1_633])
    expect(dtmfFrequencies("7")).toEqual([852, 1_209])
    expect(dtmfFrequencies("8")).toEqual([852, 1_336])
    expect(dtmfFrequencies("9")).toEqual([852, 1_477])
    expect(dtmfFrequencies("C")).toEqual([852, 1_633])
    expect(dtmfFrequencies("*")).toEqual([941, 1_209])
    expect(dtmfFrequencies("0")).toEqual([941, 1_336])
    expect(dtmfFrequencies("#")).toEqual([941, 1_477])
    expect(dtmfFrequencies("D")).toEqual([941, 1_633])
    expect(normalizeDtmfDigits(" +1 (555) 123-4567 ")).toBe("15551234567")
  })

  it("generates exact DTMF tone, gap and sequence lengths with the right pairs", () => {
    const generated = synthesize(
      valuesFor("dtmf-generator", {
        digits: "1#",
        dtmfTone: 100,
        dtmfGap: 50,
        sampleRate: "8000",
        volume: 80,
      }),
    )
    const samples = samplesOf(generated.pcm)
    expect(samples).toHaveLength(2_000)
    expect(generated.pcm.duration).toBe(0.25)
    const first = samples.subarray(0, 800)
    expect(goertzel(first, 8_000, 697)).toBeGreaterThan(0.2)
    expect(goertzel(first, 8_000, 1_209)).toBeGreaterThan(0.2)
    expect(goertzel(first, 8_000, 941)).toBeLessThan(0.05)
    expect(goertzel(first, 8_000, 1_477)).toBeLessThan(0.05)
    expect(bestPeak(samples.subarray(800, 1_200))).toBe(0)
    const second = samples.subarray(1_200)
    expect(goertzel(second, 8_000, 941)).toBeGreaterThan(0.2)
    expect(goertzel(second, 8_000, 1_477)).toBeGreaterThan(0.2)
    expect(goertzel(second, 8_000, 697)).toBeLessThan(0.05)
  })

  it("sweeps linearly from the start to the end frequency", () => {
    const generated = synthesize(
      valuesFor("frequency-sweep", {
        sweepStart: 200,
        sweepEnd: 1_000,
        sweepShape: "linear",
        duration: 1,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    const samples = samplesOf(generated.pcm)
    expect(samples).toHaveLength(8_000)
    expect(zeroCrossingFrequency(samples.subarray(0, 800), 8_000)).toBeGreaterThan(210)
    expect(zeroCrossingFrequency(samples.subarray(0, 800), 8_000)).toBeLessThan(280)
    expect(zeroCrossingFrequency(samples.subarray(7_200), 8_000)).toBeGreaterThan(920)
    expect(zeroCrossingFrequency(samples.subarray(7_200), 8_000)).toBeLessThan(1_000)
    expect(sweepFrequencyAt(0, 200, 1_000, 1, "linear")).toBe(200)
    expect(sweepFrequencyAt(0.5, 200, 1_000, 1, "linear")).toBe(600)
    expect(sweepFrequencyAt(1, 200, 1_000, 1, "linear")).toBe(1_000)
  })

  it("keeps equal ratios per octave for an exponential sweep", () => {
    expect(sweepFrequencyAt(0, 200, 800, 1, "exponential")).toBe(200)
    expect(sweepFrequencyAt(0.5, 200, 800, 1, "exponential")).toBeCloseTo(400, 6)
    expect(sweepFrequencyAt(1, 200, 800, 1, "exponential")).toBe(800)
  })

  it("renders an exact metronome grid with a louder first beat", () => {
    const values = valuesFor("metronome", {
      bpm: 120,
      beatsPerBar: 4,
      bars: 1,
      clickFrequency: 1_000,
      sampleRate: "8000",
      volume: 100,
    })
    const generated = synthesize(values)
    const samples = samplesOf(generated.pcm)
    expect(metronomeSeconds(120, 4, 1)).toBe(2)
    expect(samples).toHaveLength(16_000)
    expect(bestPeak(samples.subarray(0, 240))).toBeGreaterThan(0.8)
    expect(bestPeak(samples.subarray(4_000, 4_240))).toBeGreaterThan(0.45)
    expect(bestPeak(samples.subarray(8_000, 8_240))).toBeGreaterThan(0.45)
    expect(bestPeak(samples.subarray(12_000, 12_240))).toBeGreaterThan(0.45)
    expect(bestPeak(samples.subarray(1_000, 1_400))).toBe(0)
    expect(bestPeak(samples.subarray(0, 240))).toBeGreaterThan(
      bestPeak(samples.subarray(4_000, 4_240)),
    )
  })

  it("makes white, pink and brown noise deterministic per seed and independent per channel", () => {
    const white = synthesize(
      valuesFor("noise-generator", {
        noiseColor: "white",
        seed: 42,
        duration: 0.5,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    const whiteAgain = synthesize(
      valuesFor("noise-generator", {
        noiseColor: "white",
        seed: 42,
        duration: 0.5,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    const otherSeed = synthesize(
      valuesFor("noise-generator", {
        noiseColor: "white",
        seed: 43,
        duration: 0.5,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    expect(white.pcm.channels).toHaveLength(2)
    expect(samplesOf(white.pcm, 0)).toEqual(samplesOf(whiteAgain.pcm, 0))
    expect(samplesOf(white.pcm, 1)).toEqual(samplesOf(whiteAgain.pcm, 1))
    expect(samplesOf(white.pcm, 0)).not.toEqual(samplesOf(otherSeed.pcm, 0))
    expect(samplesOf(white.pcm, 0)).not.toEqual(samplesOf(white.pcm, 1))
    for (const color of ["white", "pink", "brown"] as const) {
      const noise = synthesize(
        valuesFor("noise-generator", {
          noiseColor: color,
          seed: 7,
          duration: 0.5,
          sampleRate: "8000",
          volume: 100,
        }),
      )
      for (const channel of noise.pcm.channels) {
        expect(bestPeak(channel)).toBeLessThanOrEqual(1)
        expect(bestPeak(channel)).toBeGreaterThan(0.1)
        expect(Math.abs(channel.reduce((sum, value) => sum + value, 0) / channel.length)).toBeLessThan(
          0.1,
        )
      }
    }
    const pink = synthesize(
      valuesFor("noise-generator", {
        noiseColor: "pink",
        seed: 7,
        duration: 0.5,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    const brown = synthesize(
      valuesFor("noise-generator", {
        noiseColor: "brown",
        seed: 7,
        duration: 0.5,
        sampleRate: "8000",
        volume: 100,
      }),
    )
    expect(samplesOf(pink.pcm, 0)).not.toEqual(samplesOf(white.pcm, 0))
    expect(samplesOf(brown.pcm, 0)).not.toEqual(samplesOf(pink.pcm, 0))
  })

  it("has reproducible PRNG output and includes the seed in the noise filename", async () => {
    const first = createSeededRandom(123)
    const second = createSeededRandom(123)
    const values = Array.from({ length: 8 }, () => first())
    expect(values).toEqual(Array.from({ length: 8 }, () => second()))
    const result = await run("noise-generator", {
      noiseColor: "brown",
      seed: 123,
      duration: 0.1,
      sampleRate: "8000",
    })
    expect(fileOf(result).name).toBe("noise-brown-seed-123.wav")
    expect(result.primaryText).toContain("Generated brown noise")
  })
})

describe("tone-generator limits and notices", () => {
  it("caps duration, sample rate and frames at the documented boundary", () => {
    expect(MAX_FRAMES).toBe(5_760_000)
    expect(frameCountFor(48_000, 120)).toBe(MAX_FRAMES)
    expect(() => frameCountFor(48_000, 121)).toThrow(/at most 120 seconds/u)
    expect(() => frameCountFor(96_000, 1)).toThrow(/between 8000 and 48000 Hz/u)
    expect(() => frameCountFor(8_000, 0.01)).toThrow(/at least 0.05 seconds/u)
    expect(() => checkFrameBudget(MAX_FRAMES + 1, 48_000, "This test")).toThrow(
      /over the 5,760,000-frame cap/u,
    )
  })

  it("returns an error notice for a metronome that exceeds the frame cap", async () => {
    const result = await run("metronome", {
      bpm: 30,
      beatsPerBar: 16,
      bars: 64,
      sampleRate: "48000",
    })
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    expect(result.blocks[0]?.kind === "notice" ? result.blocks[0].body : "").toMatch(
      /120 seconds|frame cap/u,
    )
  })

  it("rejects an invalid DTMF key with a notice naming the key", async () => {
    const result = await run("dtmf-generator", { digits: "12X" })
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    expect(JSON.stringify(result.blocks[0])).toContain("X")
  })

  it("rejects more than 64 DTMF keys", async () => {
    const result = await run("dtmf-generator", { digits: "1".repeat(MAX_DTMF_DIGITS + 1) })
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    expect(JSON.stringify(result.blocks[0])).toContain("at most 64")
  })

  it("returns a notice for an empty DTMF sequence", async () => {
    const result = await run("dtmf-generator", { digits: " - " })
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
