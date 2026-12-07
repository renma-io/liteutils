import type { ValuesOf } from "@liteutils/toolkit"
import { abortIfNeeded } from "../_shared/input.ts"
import { mediaInputError, type PcmAudio } from "../_shared/media.ts"
import type { meta } from "./meta.ts"

export type ToneValues = ValuesOf<typeof meta.fields>
export type Waveform = ToneValues["waveform"]
export type SweepShape = ToneValues["sweepShape"]
export type NoiseColor = ToneValues["noiseColor"]

export const MIN_SAMPLE_RATE = 8_000
export const MAX_SAMPLE_RATE = 48_000
export const MIN_DURATION = 0.05
export const MAX_DURATION = 120
/** 120 seconds at 48 kHz, the largest per-channel frame count. */
export const MAX_FRAMES = 5_760_000
export const MAX_DTMF_DIGITS = 64
export const MIN_FREQUENCY = 20
export const MAX_FREQUENCY = 20_000
/** 5 ms of linear fade at both ends of a continuous waveform. */
export const FADE_SECONDS = 0.005

const TWO_PI = Math.PI * 2
const CHECK_INTERVAL = 65_536

const numberLabel = (value: number): string =>
  Number.isInteger(value) ? String(value) : value.toFixed(2).replace(/\.?0+$/u, "")

const assertSampleRate = (rate: number): number => {
  if (!Number.isInteger(rate) || rate < MIN_SAMPLE_RATE || rate > MAX_SAMPLE_RATE) {
    mediaInputError(`Choose a sample rate between ${MIN_SAMPLE_RATE} and ${MAX_SAMPLE_RATE} Hz.`)
  }
  return rate
}

export const sampleRateOf = (value: string): number => assertSampleRate(Number(value))

const checkAbort = (signal?: AbortSignal): void => {
  if (signal?.aborted === true) abortIfNeeded(signal)
}

export const frequencyOf = (value: number, label: string): number => {
  if (!Number.isFinite(value) || value < MIN_FREQUENCY || value > MAX_FREQUENCY) {
    mediaInputError(`${label} must be between ${MIN_FREQUENCY} and ${MAX_FREQUENCY} Hz.`)
  }
  return value
}

export const checkFrameBudget = (frames: number, sampleRate: number, label: string): number => {
  assertSampleRate(sampleRate)
  if (!Number.isFinite(frames) || frames < 1) {
    mediaInputError(`${label} is too short to produce one audio frame.`)
  }
  if (frames > MAX_FRAMES) {
    mediaInputError(
      `${label} needs ${Math.round(frames).toLocaleString("en-US")} frames, over the ${MAX_FRAMES.toLocaleString("en-US")}-frame cap (${MAX_DURATION} s at ${MAX_SAMPLE_RATE} Hz). Shorten it or lower the sample rate.`,
    )
  }
  return Math.round(frames)
}

export const frameCountFor = (sampleRate: number, seconds: number, label = "Duration"): number => {
  assertSampleRate(sampleRate)
  if (!Number.isFinite(seconds) || seconds < MIN_DURATION) {
    mediaInputError(`Duration must be at least ${MIN_DURATION} seconds.`)
  }
  if (seconds > MAX_DURATION) {
    mediaInputError(`Duration must be at most ${MAX_DURATION} seconds.`)
  }
  return checkFrameBudget(Math.round(seconds * sampleRate), sampleRate, label)
}

const fadeFramesFor = (frames: number, sampleRate: number): number =>
  Math.min(Math.round(sampleRate * FADE_SECONDS), Math.floor(frames / 2))

const fadeGain = (index: number, frames: number, fadeFrames: number): number => {
  if (fadeFrames <= 0) return 1
  if (index < fadeFrames) return index / fadeFrames
  if (index >= frames - fadeFrames) return Math.max(0, (frames - 1 - index) / fadeFrames)
  return 1
}

/** One cycle of the selected waveform, normalised to [-1, 1]. */
export const waveformSample = (phase: number, waveform: Waveform): number => {
  const sine = Math.sin(phase)
  switch (waveform) {
    case "square":
      return sine >= 0 ? 1 : -1
    case "triangle":
      return (2 / Math.PI) * Math.asin(sine)
    case "sawtooth": {
      const cycle = phase / TWO_PI
      return 2 * (cycle - Math.floor(cycle + 0.5))
    }
    default:
      return sine
  }
}

const renderTone = (
  sampleRate: number,
  duration: number,
  amplitude: number,
  frequency: number,
  waveform: Waveform,
  signal?: AbortSignal,
): PcmAudio => {
  const frames = frameCountFor(sampleRate, duration)
  const fadeFrames = fadeFramesFor(frames, sampleRate)
  const samples = new Float32Array(frames)
  const phaseStep = (TWO_PI * frequency) / sampleRate
  for (let index = 0; index < frames; index += 1) {
    if (index % CHECK_INTERVAL === 0) checkAbort(signal)
    samples[index] =
      waveformSample(phaseStep * index, waveform) * amplitude * fadeGain(index, frames, fadeFrames)
  }
  return { sampleRate, channels: [samples], duration: frames / sampleRate }
}

const renderBinaural = (
  sampleRate: number,
  duration: number,
  amplitude: number,
  carrier: number,
  beat: number,
  signal?: AbortSignal,
): PcmAudio => {
  const frames = frameCountFor(sampleRate, duration)
  const fadeFrames = fadeFramesFor(frames, sampleRate)
  const left = new Float32Array(frames)
  const right = new Float32Array(frames)
  const leftStep = (TWO_PI * carrier) / sampleRate
  const rightStep = (TWO_PI * (carrier + beat)) / sampleRate
  for (let index = 0; index < frames; index += 1) {
    if (index % CHECK_INTERVAL === 0) checkAbort(signal)
    const gain = amplitude * fadeGain(index, frames, fadeFrames)
    left[index] = Math.sin(leftStep * index) * gain
    right[index] = Math.sin(rightStep * index) * gain
  }
  return { sampleRate, channels: [left, right], duration: frames / sampleRate }
}

const DTMF_FREQUENCIES: Readonly<Record<string, readonly [number, number]>> = {
  "1": [697, 1_209],
  "2": [697, 1_336],
  "3": [697, 1_477],
  A: [697, 1_633],
  "4": [770, 1_209],
  "5": [770, 1_336],
  "6": [770, 1_477],
  B: [770, 1_633],
  "7": [852, 1_209],
  "8": [852, 1_336],
  "9": [852, 1_477],
  C: [852, 1_633],
  "*": [941, 1_209],
  "0": [941, 1_336],
  "#": [941, 1_477],
  D: [941, 1_633],
}

export const dtmfFrequencies = (key: string): readonly [number, number] | undefined =>
  DTMF_FREQUENCIES[key.toUpperCase()]

/** Phone-number punctuation is ignored; every other unknown key is rejected. */
export const normalizeDtmfDigits = (value: string): string =>
  value.toUpperCase().replace(/[\s\-().+/]/gu, "")

const renderDtmf = (
  sampleRate: number,
  digits: string,
  toneMs: number,
  gapMs: number,
  amplitude: number,
  signal?: AbortSignal,
): PcmAudio => {
  const keys = normalizeDtmfDigits(digits)
  if (keys.length === 0) mediaInputError("Type at least one DTMF digit, *, # or A–D key.")
  if (keys.length > MAX_DTMF_DIGITS) {
    mediaInputError(`Use at most ${MAX_DTMF_DIGITS} DTMF keys per run.`)
  }
  for (const key of keys) {
    if (dtmfFrequencies(key) === undefined) {
      mediaInputError(
        `“${key}” is not a DTMF key. Use digits 0–9, *, # or A–D, or remove the character.`,
      )
    }
  }
  if (!Number.isFinite(toneMs) || toneMs < 20 || toneMs > 1_000) {
    mediaInputError("Tone length must be between 20 and 1,000 milliseconds.")
  }
  if (!Number.isFinite(gapMs) || gapMs < 0 || gapMs > 1_000) {
    mediaInputError("Gap length must be between 0 and 1,000 milliseconds.")
  }
  const toneFrames = Math.max(1, Math.round((toneMs / 1_000) * sampleRate))
  const gapFrames = Math.max(0, Math.round((gapMs / 1_000) * sampleRate))
  const frames = checkFrameBudget(
    toneFrames * keys.length + gapFrames * (keys.length - 1),
    sampleRate,
    "This DTMF sequence",
  )
  const samples = new Float32Array(frames)
  const fadeFrames = fadeFramesFor(toneFrames, sampleRate)
  const peak = amplitude * 0.5
  let offset = 0
  for (const key of keys) {
    const frequencies = dtmfFrequencies(key)
    if (frequencies === undefined) continue
    const [row, column] = frequencies
    const rowStep = (TWO_PI * row) / sampleRate
    const columnStep = (TWO_PI * column) / sampleRate
    for (let index = 0; index < toneFrames; index += 1) {
      if (index % CHECK_INTERVAL === 0) checkAbort(signal)
      const gain = peak * fadeGain(index, toneFrames, fadeFrames)
      samples[offset + index] = (Math.sin(rowStep * index) + Math.sin(columnStep * index)) * gain
    }
    offset += toneFrames + gapFrames
  }
  return { sampleRate, channels: [samples], duration: frames / sampleRate }
}

export const sweepFrequencyAt = (
  seconds: number,
  start: number,
  end: number,
  duration: number,
  shape: SweepShape,
): number => {
  const position = duration <= 0 ? 0 : Math.min(1, Math.max(0, seconds / duration))
  if (shape === "exponential" && start > 0 && end > 0 && Math.abs(end - start) > 1e-9) {
    return start * (end / start) ** position
  }
  return start + (end - start) * position
}

export const sweepPhaseAt = (
  seconds: number,
  start: number,
  end: number,
  duration: number,
  shape: SweepShape,
): number => {
  if (duration <= 0) return 0
  const ratio = start > 0 && end > 0 ? end / start : 1
  if (shape === "exponential" && Math.abs(ratio - 1) > 1e-9) {
    const rate = Math.log(ratio)
    return TWO_PI * start * (duration / rate) * (Math.exp((rate * seconds) / duration) - 1)
  }
  return TWO_PI * (start * seconds + (0.5 * (end - start) * seconds * seconds) / duration)
}

const renderSweep = (
  sampleRate: number,
  duration: number,
  amplitude: number,
  start: number,
  end: number,
  shape: SweepShape,
  signal?: AbortSignal,
): PcmAudio => {
  const frames = frameCountFor(sampleRate, duration)
  const fadeFrames = fadeFramesFor(frames, sampleRate)
  const samples = new Float32Array(frames)
  for (let index = 0; index < frames; index += 1) {
    if (index % CHECK_INTERVAL === 0) checkAbort(signal)
    const seconds = index / sampleRate
    samples[index] =
      Math.sin(sweepPhaseAt(seconds, start, end, duration, shape)) *
      amplitude *
      fadeGain(index, frames, fadeFrames)
  }
  return { sampleRate, channels: [samples], duration: frames / sampleRate }
}

export const metronomeSeconds = (bpm: number, beatsPerBar: number, bars: number): number => {
  if (!Number.isFinite(bpm) || bpm <= 0) mediaInputError("Tempo must be a positive number of BPM.")
  if (!Number.isInteger(beatsPerBar) || beatsPerBar < 1) {
    mediaInputError("Beats per bar must be a whole number of at least 1.")
  }
  if (!Number.isInteger(bars) || bars < 1) mediaInputError("Bars must be a whole number of at least 1.")
  return (bars * beatsPerBar * 60) / bpm
}

const renderMetronome = (
  sampleRate: number,
  amplitude: number,
  bpm: number,
  beatsPerBar: number,
  bars: number,
  clickFrequency: number,
  signal?: AbortSignal,
): PcmAudio => {
  const duration = metronomeSeconds(bpm, beatsPerBar, bars)
  const frames = frameCountFor(sampleRate, duration, "This metronome")
  const beatInterval = 60 / bpm
  const beatFrames = (beatInterval * sampleRate) / 1
  const clickFrames = Math.max(1, Math.min(Math.round(sampleRate * 0.03), Math.floor(beatFrames / 2)))
  const attackFrames = Math.max(1, Math.min(Math.round(sampleRate * 0.001), clickFrames))
  const samples = new Float32Array(frames)
  const totalBeats = bars * beatsPerBar
  for (let beat = 0; beat < totalBeats; beat += 1) {
    if (beat % 64 === 0) checkAbort(signal)
    const start = Math.min(frames - 1, Math.round(beat * beatFrames))
    const accented = beat % beatsPerBar === 0
    const frequency = accented ? clickFrequency * 1.5 : clickFrequency
    const peak = accented ? amplitude : amplitude * 0.6
    const step = (TWO_PI * frequency) / sampleRate
    for (let index = 0; index < clickFrames && start + index < frames; index += 1) {
      const attack = index < attackFrames ? index / attackFrames : 1
      const decay = Math.exp((-4 * index) / clickFrames)
      const position = start + index
      samples[position] = (samples[position] ?? 0) + Math.sin(step * index) * peak * attack * decay
    }
  }
  for (let index = 0; index < frames; index += 1) {
    samples[index] = Math.max(-1, Math.min(1, samples[index] ?? 0))
  }
  return { sampleRate, channels: [samples], duration: frames / sampleRate }
}

/** Mulberry32: small, fast and identical in every browser and in Node. */
export const createSeededRandom = (seed: number): (() => number) => {
  let state = (Math.trunc(seed) >>> 0) || 1
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

const renderNoise = (
  sampleRate: number,
  duration: number,
  amplitude: number,
  color: NoiseColor,
  seed: number,
  signal?: AbortSignal,
): PcmAudio => {
  if (!Number.isInteger(seed) || seed < 1 || seed > 2_147_483_647) {
    mediaInputError("Seed must be a whole number between 1 and 2,147,483,647.")
  }
  const frames = frameCountFor(sampleRate, duration)
  const fadeFrames = fadeFramesFor(frames, sampleRate)
  const channels = Array.from({ length: 2 }, (_, channel) => {
    const samples = new Float32Array(frames)
    const random = createSeededRandom(seed + channel * 0x9e3779b9)
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let brown = 0
    for (let index = 0; index < frames; index += 1) {
      if (index % CHECK_INTERVAL === 0) checkAbort(signal)
      const white = random() * 2 - 1
      let sample: number
      if (color === "pink") {
        b0 = 0.99765 * b0 + white * 0.099046
        b1 = 0.963 * b1 + white * 0.2965164
        b2 = 0.57 * b2 + white * 1.0526913
        sample = (b0 + b1 + b2 + white * 0.1848) * 0.125
      } else if (color === "brown") {
        brown = (brown + 0.02 * white) / 1.02
        sample = Math.max(-1, Math.min(1, brown * 3.5))
      } else {
        sample = white
      }
      samples[index] = sample * amplitude * fadeGain(index, frames, fadeFrames)
    }
    return samples
  })
  return { sampleRate, channels, duration: frames / sampleRate }
}

export interface SynthesizedAudio {
  readonly pcm: PcmAudio
  readonly fileName: string
  readonly title: string
  readonly detail: string
}

const toneTitle = (frequency: number, waveform: Waveform): string =>
  `Generated a ${numberLabel(frequency)} Hz ${waveform} tone`

const fileNameFrequency = (value: number): string => numberLabel(value)

export const synthesize = (values: ToneValues, signal?: AbortSignal): SynthesizedAudio => {
  const sampleRate = sampleRateOf(values.sampleRate)
  const amplitude = Math.min(1, Math.max(0, values.volume / 100))
  switch (values.mode) {
    case "binaural": {
      const carrier = frequencyOf(values.carrier, "Carrier")
      if (!Number.isFinite(values.beat) || values.beat < 0.5 || values.beat > 40) {
        mediaInputError("Beat difference must be between 0.5 and 40 Hz.")
      }
      const pcm = renderBinaural(
        sampleRate,
        values.duration,
        amplitude,
        carrier,
        values.beat,
        signal,
      )
      return {
        pcm,
        fileName: `binaural-${fileNameFrequency(carrier)}hz-${fileNameFrequency(values.beat)}hz.wav`,
        title: `Generated a ${numberLabel(carrier)} Hz / ${numberLabel(carrier + values.beat)} Hz binaural beat`,
        detail: `Carrier: ${numberLabel(carrier)} Hz · difference: ${numberLabel(values.beat)} Hz · stereo`,
      }
    }
    case "dtmf": {
      const pcm = renderDtmf(
        sampleRate,
        values.digits,
        values.dtmfTone,
        values.dtmfGap,
        amplitude,
        signal,
      )
      const keys = normalizeDtmfDigits(values.digits)
      return {
        pcm,
        fileName: `dtmf-${keys.toLowerCase().replaceAll("*", "star").replaceAll("#", "hash")}.wav`,
        title: `Generated ${keys.length} DTMF ${keys.length === 1 ? "tone" : "tones"}`,
        detail: `Keys: ${keys} · ${numberLabel(values.dtmfTone)} ms tone · ${numberLabel(values.dtmfGap)} ms gap · mono`,
      }
    }
    case "sweep": {
      const start = frequencyOf(values.sweepStart, "Start frequency")
      const end = frequencyOf(values.sweepEnd, "End frequency")
      const pcm = renderSweep(
        sampleRate,
        values.duration,
        amplitude,
        start,
        end,
        values.sweepShape,
        signal,
      )
      return {
        pcm,
        fileName: `sweep-${fileNameFrequency(start)}hz-${fileNameFrequency(end)}hz.wav`,
        title: `Generated a ${numberLabel(start)}–${numberLabel(end)} Hz ${values.sweepShape} sweep`,
        detail: `Sweep: ${numberLabel(start)} → ${numberLabel(end)} Hz · ${values.sweepShape}`,
      }
    }
    case "metronome": {
      if (
        !Number.isFinite(values.clickFrequency) ||
        values.clickFrequency < 200 ||
        values.clickFrequency > 4_000
      ) {
        mediaInputError("Click pitch must be between 200 and 4,000 Hz.")
      }
      const pcm = renderMetronome(
        sampleRate,
        amplitude,
        values.bpm,
        values.beatsPerBar,
        values.bars,
        values.clickFrequency,
        signal,
      )
      return {
        pcm,
        fileName: `metronome-${numberLabel(values.bpm)}bpm.wav`,
        title: `Generated a ${numberLabel(values.bpm)} BPM metronome`,
        detail: `Tempo: ${numberLabel(values.bpm)} BPM · ${values.beatsPerBar}/4 · ${values.bars} ${values.bars === 1 ? "bar" : "bars"} · accented first beat`,
      }
    }
    case "noise": {
      const pcm = renderNoise(
        sampleRate,
        values.duration,
        amplitude,
        values.noiseColor,
        values.seed,
        signal,
      )
      return {
        pcm,
        fileName: `noise-${values.noiseColor}-seed-${values.seed}.wav`,
        title: `Generated ${values.noiseColor} noise`,
        detail: `Colour: ${values.noiseColor} · seed: ${values.seed} · stereo`,
      }
    }
    default: {
      const frequency = frequencyOf(values.frequency, "Frequency")
      const pcm = renderTone(
        sampleRate,
        values.duration,
        amplitude,
        frequency,
        values.waveform,
        signal,
      )
      return {
        pcm,
        fileName: `tone-${fileNameFrequency(frequency)}hz.wav`,
        title: toneTitle(frequency, values.waveform),
        detail: `Waveform: ${values.waveform} · frequency: ${numberLabel(frequency)} Hz · mono`,
      }
    }
  }
}
