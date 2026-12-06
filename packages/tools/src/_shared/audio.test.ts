import { describe, expect, it } from "vitest"
import {
  audioFile,
  audioSummary,
  channelsForWav,
  detectSourceSampleRate,
  encodeWav,
  flacSampleRate,
  m4aSampleRate,
  mp3SampleRate,
  normalizePcm,
  oggSampleRate,
  opusHeadSampleRate,
  peakOf,
  resamplePcm,
  slicePcm,
  wavSampleRate,
} from "./audio.ts"
import { MediaInputError } from "./media.ts"
import { riffWaveHeader, sinePcm, wavBytesFromPcm } from "./mediaFixtures.ts"

const ascii = (value: string): number[] => {
  const codes: Array<number> = []
  for (let index = 0; index < value.length; index += 1) codes.push(value.charCodeAt(index))
  return codes
}

const bytesOf = (...parts: ReadonlyArray<ReadonlyArray<number>>): Uint8Array =>
  Uint8Array.from(parts.flat())

describe("shared audio helpers", () => {
  const pcm = sinePcm({ sampleRate: 8_000, seconds: 0.1, frequency: 440, amplitude: 0.5 })

  it("reads the sample rate from a RIFF/WAVE header", () => {
    const wav = wavBytesFromPcm(pcm)
    expect(wavSampleRate(wav)).toBe(8_000)
    expect(wavSampleRate(bytesOf(ascii("RIFF"), [0, 0, 0, 0], ascii("WAVE")))).toBeUndefined()
  })

  it("detects each legacy container from its header", () => {
    const wav = new File([wavBytesFromPcm(pcm)], "tone.wav", { type: "audio/wav" })
    expect(detectSourceSampleRate(wav, wavBytesFromPcm(pcm))).toBe(8_000)

    const mp3 = bytesOf([0xff, 0xfb, 0x90, 0x00])
    expect(mp3SampleRate(mp3)).toBe(44_100)
    expect(detectSourceSampleRate(new File([], "track.mp3", { type: "audio/mpeg" }), mp3)).toBe(
      44_100,
    )

    const flac = new Uint8Array(24)
    flac.set(ascii("fLaC"))
    const rate = 44_100
    flac[18] = (rate >> 12) & 0xff
    flac[19] = (rate >> 4) & 0xff
    flac[20] = (rate << 4) & 0xff
    expect(flacSampleRate(flac)).toBe(44_100)
    expect(
      detectSourceSampleRate(new File([], "track.flac", { type: "audio/flac" }), flac),
    ).toBe(44_100)

    const opus = new Uint8Array(27 + 16)
    opus.set(ascii("OggS"), 0)
    opus[26] = 0
    opus.set(ascii("OpusHead"), 27)
    new DataView(opus.buffer).setUint32(27 + 12, 48_000, true)
    expect(oggSampleRate(opus)).toBe(48_000)
    expect(opusHeadSampleRate(opus)).toBe(48_000)
    expect(
      detectSourceSampleRate(new File([], "track.ogg", { type: "audio/ogg" }), opus),
    ).toBe(48_000)
    expect(
      detectSourceSampleRate(new File([], "track.webm", { type: "audio/webm" }), opus),
    ).toBe(48_000)

    const m4a = new Uint8Array(24)
    m4a.set(ascii("mdhd"), 4)
    new DataView(m4a.buffer).setUint32(20, 44_100, false)
    expect(m4aSampleRate(m4a)).toBe(44_100)
    expect(
      detectSourceSampleRate(new File([], "track.m4a", { type: "audio/mp4" }), m4a),
    ).toBe(44_100)
    expect(
      detectSourceSampleRate(new File([], "track.weba", { type: "audio/webm" }), new Uint8Array()),
    ).toBeUndefined()
  })

  it("writes the frozen 16-bit PCM WAV layout", () => {
    const stereo = sinePcm({ channels: 2, seconds: 0.01 })
    const wav = encodeWav(stereo)
    expect(riffWaveHeader(wav)).toMatchObject({
      riff: "RIFF",
      wave: "WAVE",
      format: 1,
      channels: 2,
      sampleRate: 8_000,
      bits: 16,
      dataSize: stereo.channels[0]?.length === undefined ? -1 : stereo.channels[0].length * 4,
    })
    expect(wav.byteLength).toBe(44 + (stereo.channels[0]?.length ?? 0) * 4)
    expect(channelsForWav(pcm)).toHaveLength(1)
    expect(channelsForWav(sinePcm({ channels: 3 }))).toHaveLength(2)
    expect(audioFile("tone.wav", pcm)).toMatchObject({ name: "tone.wav", type: "audio/wav" })
  })

  it("resamples and slices with the frozen arithmetic", () => {
    const half = resamplePcm(pcm, 4_000)
    expect(half.sampleRate).toBe(4_000)
    expect(half.channels[0]?.length).toBe(400)
    expect(half.duration).toBeCloseTo(0.1, 5)
    expect(resamplePcm(pcm, 8_000)).toBe(pcm)

    const sliced = slicePcm(pcm, { start: 0.02, end: 0.06 })
    expect(sliced.channels[0]?.length).toBe(320)
    expect(sliced.duration).toBeCloseTo(0.04, 5)
    expect(slicePcm(pcm, { start: 0, end: 1 }).channels[0]?.length).toBe(
      pcm.channels[0]?.length,
    )
  })

  it("measures and normalizes the peak with known values", () => {
    expect(peakOf(pcm)).toBeCloseTo(0.5, 5)
    const normalized = normalizePcm(pcm, -6)
    expect(normalized.gainDb).toBeCloseTo(0.021, 3)
    expect(peakOf(normalized.pcm)).toBeCloseTo(10 ** (-6 / 20), 5)
    const silent = { sampleRate: 8_000, channels: [new Float32Array(16)], duration: 0.002 }
    expect(() => normalizePcm(silent, -1)).toThrow(MediaInputError)
    expect(() => normalizePcm(silent, -1)).toThrow(/silent/iu)
  })

  it("keeps the legacy audio summary wording", () => {
    const output = audioFile("tone-normalized.wav", pcm)
    const summary = audioSummary("Normalized", new File([], "tone.wav"), output, pcm, {
      start: 0,
      end: 0.1,
    })
    expect(summary).toContain("Normalized tone.wav")
    expect(summary).toContain("Range: 0:00.0 – 0:00.1 (0.1 s)")
    expect(summary).toContain("Format: 8,000 Hz · mono · 16-bit PCM")
    expect(summary).toContain("Output: tone-normalized.wav (1.6 KB)")
  })
})
