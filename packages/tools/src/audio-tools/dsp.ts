import { abortIfNeeded } from "../_shared/input.ts"
import { clamp, mediaInputError, type PcmAudio } from "../_shared/media.ts"

/**
 * Local PCM operations for the six inventory audio utilities.
 *
 * Pitch and tempo use a granular overlap-add pass: 2,048-sample Hann grains
 * every 512 output samples (four-times overlap), linear interpolation inside
 * each grain, and a final grain anchored to the source tail. That is a good
 * preview trade-off for speech and most music. It is not a phase vocoder, so
 * dense polyphonic material can smear; both operations say so on the page.
 *
 * Speed is a plain linear resample, the same arithmetic as a tape played at a
 * different rate: duration and pitch move together.
 */

export const MAX_AUDIO_SECONDS = 300
export const MAX_OUTPUT_SECONDS = 600
export const MAX_OUTPUT_FRAMES = 48_000 * MAX_OUTPUT_SECONDS
export const OLA_GRAIN = 2_048
export const OLA_HOP = 512
export const MIN_SPEED = 0.25
export const MAX_SPEED = 4
export const MIN_TEMPO = 0.5
export const MAX_TEMPO = 2
export const MIN_PITCH_SEMITONES = -12
export const MAX_PITCH_SEMITONES = 12

export type ChannelMode = "mono" | "stereo"

const OLA_WINDOW = new Float32Array(OLA_GRAIN)
for (let index = 0; index < OLA_GRAIN; index += 1) {
  OLA_WINDOW[index] = 0.5 - 0.5 * Math.cos((2 * Math.PI * index) / (OLA_GRAIN - 1))
}

const checkAbort = (signal?: AbortSignal): void => {
  if (signal !== undefined) abortIfNeeded(signal)
}

export const frameCount = (pcm: PcmAudio): number => pcm.channels[0]?.length ?? 0

const sampleAt = (channel: Float32Array, position: number): number => {
  const left = Math.floor(position)
  const right = Math.min(left + 1, channel.length - 1)
  const weight = position - left
  const leftSample = channel[left] ?? 0
  const rightSample = channel[right] ?? leftSample
  return leftSample + (rightSample - leftSample) * weight
}

const checkedOutputFrames = (frames: number, sampleRate: number): number => {
  if (
    !Number.isFinite(frames) ||
    frames < 1 ||
    frames > MAX_OUTPUT_FRAMES ||
    frames / sampleRate > MAX_OUTPUT_SECONDS
  ) {
    return mediaInputError(
      "This setting would create an audio file longer than ten minutes. Raise the speed or trim the source first.",
    )
  }
  return Math.round(frames)
}

export const assertAudioDuration = (pcm: PcmAudio, signal?: AbortSignal): void => {
  checkAbort(signal)
  const frames = frameCount(pcm)
  if (!Number.isFinite(pcm.duration) || pcm.duration <= 0 || frames === 0) {
    mediaInputError("This file did not decode into usable audio samples. Try another file.")
  }
  if (pcm.duration > MAX_AUDIO_SECONDS + 1e-6) {
    mediaInputError(
      `This file is ${(pcm.duration / 60).toFixed(1)} minutes long. Audio tools accept up to five minutes per run, so trim the source first.`,
    )
  }
}

const mapChannels = (
  pcm: PcmAudio,
  transform: (channel: Float32Array, index: number) => Float32Array,
  signal?: AbortSignal,
): PcmAudio => {
  const channels = pcm.channels.map((channel, index) => {
    checkAbort(signal)
    return transform(channel, index)
  })
  const frames = channels[0]?.length ?? 0
  return { sampleRate: pcm.sampleRate, channels, duration: frames / pcm.sampleRate }
}

/** Tape-style speed: the duration and the pitch move together. */
export const resampleLinear = (pcm: PcmAudio, factor: number, signal?: AbortSignal): PcmAudio => {
  assertAudioDuration(pcm, signal)
  const speed = clamp(Number.isFinite(factor) ? factor : 1, MIN_SPEED, MAX_SPEED)
  const sourceLength = frameCount(pcm)
  const outputLength = checkedOutputFrames(sourceLength / speed, pcm.sampleRate)
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(outputLength)
    for (let index = 0; index < outputLength; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      const position = Math.min(index * speed, Math.max(0, sourceLength - 1))
      result[index] = sampleAt(channel, position)
    }
    return result
  })
  return {
    sampleRate: pcm.sampleRate,
    channels,
    duration: outputLength / pcm.sampleRate,
  }
}

const pitchChannel = (channel: Float32Array, rate: number, signal?: AbortSignal): Float32Array => {
  const length = channel.length
  const output = new Float32Array(length)
  const weights = new Float32Array(length)
  if (length < 2) return channel.slice()

  const grains: Array<readonly [outputStart: number, sourceStart: number]> = []
  for (let start = 0; start < length; start += OLA_HOP) grains.push([start, start])
  grains.push([Math.max(0, length - OLA_GRAIN), Math.max(0, Math.round(length - OLA_GRAIN * rate))])

  for (const [outputStart, sourceStart] of grains) {
    checkAbort(signal)
    for (let offset = 0; offset < OLA_GRAIN; offset += 1) {
      const position = sourceStart + offset * rate
      if (position >= length - 1) break
      const outputIndex = outputStart + offset
      if (outputIndex >= length) break
      const window = OLA_WINDOW[offset] ?? 0
      output[outputIndex] = (output[outputIndex] ?? 0) + sampleAt(channel, position) * window
      weights[outputIndex] = (weights[outputIndex] ?? 0) + window
    }
  }
  for (let index = 0; index < length; index += 1) {
    if (index % 65_536 === 0) checkAbort(signal)
    output[index] = (output[index] ?? 0) / Math.max(weights[index] ?? 0, 1e-8)
  }
  return output
}

/** Pitch shift with the duration fixed, using granular OLA. */
export const pitchShiftPcm = (pcm: PcmAudio, semitones: number, signal?: AbortSignal): PcmAudio => {
  assertAudioDuration(pcm, signal)
  const shifted = clamp(
    Number.isFinite(semitones) ? semitones : 0,
    MIN_PITCH_SEMITONES,
    MAX_PITCH_SEMITONES,
  )
  const rate = 2 ** (shifted / 12)
  checkedOutputFrames(frameCount(pcm), pcm.sampleRate)
  return mapChannels(pcm, (channel) => pitchChannel(channel, rate, signal), signal)
}

const stretchChannel = (
  channel: Float32Array,
  factor: number,
  outputLength: number,
  signal?: AbortSignal,
): Float32Array => {
  const sourceLength = channel.length
  const output = new Float32Array(outputLength)
  const weights = new Float32Array(outputLength)
  if (sourceLength < 2) {
    const result = new Float32Array(outputLength)
    result[0] = channel[0] ?? 0
    return result
  }

  const grains: Array<readonly [outputStart: number, sourceStart: number]> = []
  for (let start = 0; start < outputLength; start += OLA_HOP) {
    grains.push([start, Math.round(start * factor)])
  }
  grains.push([Math.max(0, outputLength - OLA_GRAIN), Math.max(0, sourceLength - OLA_GRAIN)])

  for (const [outputStart, sourceStart] of grains) {
    checkAbort(signal)
    for (let offset = 0; offset < OLA_GRAIN; offset += 1) {
      const sourceIndex = sourceStart + offset
      const outputIndex = outputStart + offset
      if (sourceIndex >= sourceLength || outputIndex >= outputLength) break
      const window = OLA_WINDOW[offset] ?? 0
      output[outputIndex] = (output[outputIndex] ?? 0) + (channel[sourceIndex] ?? 0) * window
      weights[outputIndex] = (weights[outputIndex] ?? 0) + window
    }
  }
  for (let index = 0; index < outputLength; index += 1) {
    if (index % 65_536 === 0) checkAbort(signal)
    output[index] = (output[index] ?? 0) / Math.max(weights[index] ?? 0, 1e-8)
  }
  return output
}

/** Tempo change with the pitch fixed, using the same granular OLA pass. */
export const tempoShiftPcm = (pcm: PcmAudio, factor: number, signal?: AbortSignal): PcmAudio => {
  assertAudioDuration(pcm, signal)
  const tempo = clamp(Number.isFinite(factor) ? factor : 1, MIN_TEMPO, MAX_TEMPO)
  const sourceLength = frameCount(pcm)
  const outputLength = checkedOutputFrames(sourceLength / tempo, pcm.sampleRate)
  const channels = pcm.channels.map((channel) =>
    stretchChannel(channel, tempo, outputLength, signal),
  )
  return {
    sampleRate: pcm.sampleRate,
    channels,
    duration: outputLength / pcm.sampleRate,
  }
}

export const reversePcm = (pcm: PcmAudio, signal?: AbortSignal): PcmAudio => {
  assertAudioDuration(pcm, signal)
  return mapChannels(
    pcm,
    (channel) => {
      const result = new Float32Array(channel.length)
      for (let index = 0; index < channel.length; index += 1) {
        if (index % 65_536 === 0) checkAbort(signal)
        result[index] = channel[channel.length - 1 - index] ?? 0
      }
      return result
    },
    signal,
  )
}

export const convertChannels = (
  pcm: PcmAudio,
  mode: ChannelMode,
  signal?: AbortSignal,
): PcmAudio => {
  assertAudioDuration(pcm, signal)
  const frames = frameCount(pcm)
  const first = pcm.channels[0]
  if (first === undefined) return mediaInputError("This file has no audio channels to convert.")

  if (mode === "stereo") {
    const second = pcm.channels[1]
    return {
      sampleRate: pcm.sampleRate,
      channels:
        second === undefined ? [first.slice(), first.slice()] : [first.slice(), second.slice()],
      duration: frames / pcm.sampleRate,
    }
  }

  if (pcm.channels.length === 1) {
    return { sampleRate: pcm.sampleRate, channels: [first], duration: frames / pcm.sampleRate }
  }

  const mixed = new Float32Array(frames)
  for (const channel of pcm.channels) {
    for (let index = 0; index < frames; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      mixed[index] = (mixed[index] ?? 0) + (channel[index] ?? 0)
    }
  }
  const divisor = pcm.channels.length
  for (let index = 0; index < frames; index += 1) {
    if (index % 65_536 === 0) checkAbort(signal)
    mixed[index] = (mixed[index] ?? 0) / divisor
  }
  return { sampleRate: pcm.sampleRate, channels: [mixed], duration: frames / pcm.sampleRate }
}

export interface SilenceResult {
  readonly pcm: PcmAudio
  readonly removedSeconds: number
  readonly gaps: number
}

/**
 * Remove every silent run at or above the minimum length, including leading
 * and trailing runs. Short gaps survive, so breaths are not chopped out by
 * accident. A fully silent file is an input error rather than an empty WAV.
 */
export const removeSilencePcm = (
  pcm: PcmAudio,
  thresholdDb: number,
  minSilenceSeconds: number,
  signal?: AbortSignal,
): SilenceResult => {
  assertAudioDuration(pcm, signal)
  const frames = frameCount(pcm)
  const threshold = 10 ** (clamp(thresholdDb, -60, -20) / 20)
  const minimumFrames = Math.max(1, Math.round(clamp(minSilenceSeconds, 0.05, 5) * pcm.sampleRate))
  const silent = (index: number): boolean => {
    for (const channel of pcm.channels) {
      if (Math.abs(channel[index] ?? 0) > threshold) return false
    }
    return true
  }

  const kept: Array<readonly [start: number, end: number]> = []
  let removedFrames = 0
  let gaps = 0
  let index = 0
  while (index < frames) {
    if (index % 65_536 === 0) checkAbort(signal)
    const isSilent = silent(index)
    let end = index + 1
    while (end < frames && silent(end) === isSilent) end += 1
    if (isSilent && end - index >= minimumFrames) {
      removedFrames += end - index
      gaps += 1
    } else {
      kept.push([index, end])
    }
    index = end
  }

  if (removedFrames === 0) {
    return { pcm, removedSeconds: 0, gaps: 0 }
  }
  const outputFrames = frames - removedFrames
  if (outputFrames === 0) {
    mediaInputError("The whole file is silent. There is no audio left to keep.")
  }
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(outputFrames)
    let offset = 0
    for (const [start, end] of kept) {
      checkAbort(signal)
      result.set(channel.subarray(start, end), offset)
      offset += end - start
    }
    return result
  })
  return {
    pcm: { sampleRate: pcm.sampleRate, channels, duration: outputFrames / pcm.sampleRate },
    removedSeconds: removedFrames / pcm.sampleRate,
    gaps,
  }
}
