import { fmt } from "@liteutils/toolkit"
import {
  channelLabel,
  clamp,
  MediaInputError,
  mediaInputError,
  timecode,
  type AudioRange,
  type PcmAudio,
} from "./media.ts"

const checkAbort = (signal?: AbortSignal): void => {
  if (signal?.aborted === true) throw new DOMException("The job was cancelled.", "AbortError")
}

/**
 * PCM decoding and WAV writing, copied from the frozen media drawer.
 *
 * `decodePcm` uses the browser's own decoder, which keeps MP3, M4A, Ogg and
 * FLAC support local. Everything after decoding is pure arithmetic, so the
 * Node suite exercises resampling, slicing, normalization and the WAV header.
 */

const asciiAt = (bytes: Uint8Array, offset: number, value: string): boolean => {
  if (offset < 0 || offset + value.length > bytes.length) return false
  for (let index = 0; index < value.length; index += 1) {
    if (bytes[offset + index] !== value.charCodeAt(index)) return false
  }
  return true
}

const uint32At = (bytes: Uint8Array, offset: number, littleEndian = true): number => {
  if (offset < 0 || offset + 4 > bytes.length) return 0
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, 4)
  return view.getUint32(0, littleEndian)
}

export const wavSampleRate = (bytes: Uint8Array): number | undefined => {
  if (!asciiAt(bytes, 0, "RIFF") || !asciiAt(bytes, 8, "WAVE")) return undefined
  let offset = 12
  while (offset + 8 <= bytes.length) {
    const chunkSize = uint32At(bytes, offset + 4, true)
    if (asciiAt(bytes, offset, "fmt ") && offset + 16 <= bytes.length) {
      const rate = uint32At(bytes, offset + 12, true)
      return rate > 0 ? rate : undefined
    }
    if (chunkSize === 0) break
    offset += 8 + chunkSize + (chunkSize % 2)
  }
  return undefined
}

const MPEG_RATES: Readonly<Record<number, ReadonlyArray<number>>> = {
  3: [44_100, 48_000, 32_000],
  2: [22_050, 24_000, 16_000],
  0: [11_025, 12_000, 8_000],
}

export const mp3SampleRate = (bytes: Uint8Array): number | undefined => {
  let offset = 0
  if (asciiAt(bytes, 0, "ID3") && bytes.length >= 10) {
    const size =
      (((bytes[6] ?? 0) & 0x7f) << 21) |
      (((bytes[7] ?? 0) & 0x7f) << 14) |
      (((bytes[8] ?? 0) & 0x7f) << 7) |
      ((bytes[9] ?? 0) & 0x7f)
    offset = 10 + size
  }
  for (let index = offset; index + 4 <= bytes.length; index += 1) {
    const first = bytes[index] ?? 0
    const second = bytes[index + 1] ?? 0
    if (first !== 0xff || (second & 0xe0) !== 0xe0) continue
    const version = (second >> 3) & 3
    const layer = (second >> 1) & 3
    if (version === 1 || layer === 0) continue
    const third = bytes[index + 2] ?? 0
    const bitrateIndex = (third >> 4) & 0x0f
    const rateIndex = (third >> 2) & 3
    if (bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) continue
    const rate = MPEG_RATES[version]?.[rateIndex]
    if (rate !== undefined) return rate
  }
  return undefined
}

export const flacSampleRate = (bytes: Uint8Array): number | undefined => {
  if (!asciiAt(bytes, 0, "fLaC") || bytes.length < 21) return undefined
  const rate = ((bytes[18] ?? 0) << 12) | ((bytes[19] ?? 0) << 4) | ((bytes[20] ?? 0) >> 4)
  return rate > 0 ? rate : undefined
}

export const oggSampleRate = (bytes: Uint8Array): number | undefined => {
  if (!asciiAt(bytes, 0, "OggS") || bytes.length < 28) return undefined
  const packetStart = 27 + (bytes[26] ?? 0)
  if (asciiAt(bytes, packetStart, "OpusHead")) {
    const rate = uint32At(bytes, packetStart + 12, true)
    return rate > 0 ? rate : undefined
  }
  if ((bytes[packetStart] ?? 0) === 1 && asciiAt(bytes, packetStart + 1, "vorbis")) {
    const rate = uint32At(bytes, packetStart + 12, true)
    return rate > 0 ? rate : undefined
  }
  return undefined
}

export const m4aSampleRate = (bytes: Uint8Array): number | undefined => {
  for (let index = 4; index + 20 <= bytes.length; index += 1) {
    if (!asciiAt(bytes, index, "mdhd")) continue
    const version = bytes[index + 4] ?? 0
    const rateOffset = index + (version === 1 ? 24 : 16)
    const rate = uint32At(bytes, rateOffset, false)
    if (rate >= 8_000 && rate <= 384_000) return rate
  }
  return undefined
}

export const opusHeadSampleRate = (bytes: Uint8Array): number | undefined => {
  for (let index = 0; index + 16 <= bytes.length; index += 1) {
    if (!asciiAt(bytes, index, "OpusHead")) continue
    const rate = uint32At(bytes, index + 12, true)
    if (rate >= 8_000 && rate <= 384_000) return rate
  }
  return undefined
}

export const detectSourceSampleRate = (file: File, bytes: Uint8Array): number | undefined => {
  const extension = file.name.slice(file.name.lastIndexOf(".") + 1).toLowerCase()
  const mime = file.type.toLowerCase()
  if (
    extension === "wav" ||
    extension === "wave" ||
    mime === "audio/wav" ||
    mime === "audio/x-wav"
  ) {
    return wavSampleRate(bytes)
  }
  if (extension === "mp3" || mime === "audio/mpeg") return mp3SampleRate(bytes)
  if (extension === "flac" || mime === "audio/flac" || mime === "audio/x-flac") {
    return flacSampleRate(bytes)
  }
  if (
    extension === "ogg" ||
    extension === "oga" ||
    extension === "opus" ||
    mime.includes("ogg") ||
    mime.includes("opus")
  ) {
    return oggSampleRate(bytes)
  }
  if (extension === "m4a" || mime === "audio/mp4" || mime === "audio/x-m4a") {
    return m4aSampleRate(bytes)
  }
  if (extension === "webm" || extension === "weba" || mime.includes("webm")) {
    return opusHeadSampleRate(bytes)
  }
  return undefined
}

export const createAudioContext = (sampleRate?: number): AudioContext => {
  try {
    return sampleRate === undefined ? new AudioContext() : new AudioContext({ sampleRate })
  } catch {
    try {
      return new AudioContext()
    } catch {
      return mediaInputError(
        "This browser does not expose the Web Audio API needed to decode audio.",
      )
    }
  }
}

export interface DecodeOptions {
  readonly signal?: AbortSignal
  /** Fractional progress over the decode and channel copy, 0 to 1. */
  readonly progress?: (fraction: number) => void
}

export const decodePcm = async (
  file: File,
  preferredRate?: number,
  options: DecodeOptions = {},
): Promise<PcmAudio> => {
  const { signal, progress } = options
  checkAbort(signal)
  const bytes = await file.arrayBuffer()
  checkAbort(signal)
  const detectedRate = preferredRate ?? detectSourceSampleRate(file, new Uint8Array(bytes))
  const context = createAudioContext(detectedRate)
  try {
    progress?.(0.05)
    const decode = async (): Promise<AudioBuffer> => {
      try {
        return await context.decodeAudioData(bytes)
      } catch {
        return mediaInputError(
          `${file.name} did not decode as audio in this browser. Try a WAV, MP3, M4A, Ogg, or FLAC file, or a video with an AAC or Opus audio track.`,
        )
      }
    }
    const buffer = await decode()
    checkAbort(signal)
    if (buffer.numberOfChannels === 0 || buffer.length === 0) {
      mediaInputError(`${file.name} has no audio samples to work with.`)
    }
    const channels: Array<Float32Array> = []
    for (let index = 0; index < buffer.numberOfChannels; index += 1) {
      checkAbort(signal)
      channels.push(buffer.getChannelData(index).slice())
      progress?.(0.1 + (0.55 * (index + 1)) / buffer.numberOfChannels)
    }
    const pcm: PcmAudio = {
      sampleRate: buffer.sampleRate,
      channels,
      duration: buffer.length / buffer.sampleRate,
    }
    if (detectedRate === undefined || Math.round(detectedRate) === Math.round(pcm.sampleRate)) {
      progress?.(1)
      return pcm
    }
    const resampled = resamplePcm(pcm, detectedRate, signal)
    progress?.(1)
    return resampled
  } finally {
    await context.close().catch(() => undefined)
  }
}

export const resamplePcm = (pcm: PcmAudio, sampleRate: number, signal?: AbortSignal): PcmAudio => {
  const target = Math.round(sampleRate)
  if (!Number.isFinite(target) || target <= 0 || target === Math.round(pcm.sampleRate)) return pcm
  const sourceLength = pcm.channels[0]?.length ?? 0
  const outputLength = Math.max(1, Math.round((sourceLength * target) / pcm.sampleRate))
  const step = pcm.sampleRate / target
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(outputLength)
    for (let index = 0; index < outputLength; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      const position = Math.min(index * step, Math.max(0, sourceLength - 1))
      const left = Math.floor(position)
      const right = Math.min(left + 1, sourceLength - 1)
      const weight = position - left
      const leftSample = channel[left] ?? 0
      const rightSample = channel[right] ?? leftSample
      result[index] = leftSample + (rightSample - leftSample) * weight
    }
    return result
  })
  return { sampleRate: target, channels, duration: outputLength / target }
}

export const slicePcm = (pcm: PcmAudio, range: AudioRange): PcmAudio => {
  const sourceLength = pcm.channels[0]?.length ?? 0
  const startIndex = clamp(
    Math.floor(range.start * pcm.sampleRate),
    0,
    Math.max(0, sourceLength - 1),
  )
  const endIndex = clamp(Math.ceil(range.end * pcm.sampleRate), startIndex + 1, sourceLength)
  const channels = pcm.channels.map((channel) => channel.slice(startIndex, endIndex))
  return {
    sampleRate: pcm.sampleRate,
    channels,
    duration: (endIndex - startIndex) / pcm.sampleRate,
  }
}

export const peakOf = (pcm: PcmAudio, signal?: AbortSignal): number => {
  let peak = 0
  for (const channel of pcm.channels) {
    for (let index = 0; index < channel.length; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      const value = Math.abs(channel[index] ?? 0)
      if (value > peak) peak = value
    }
  }
  return peak
}

export const normalizePcm = (
  pcm: PcmAudio,
  targetPeakDb: number,
  signal?: AbortSignal,
): { readonly pcm: PcmAudio; readonly gainDb: number } => {
  const peak = peakOf(pcm, signal)
  if (peak < 1e-6) {
    mediaInputError("This file is silent. Normalization would not make it audible.")
  }
  const target = 10 ** (clamp(targetPeakDb, -60, 0) / 20)
  const gain = target / peak
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(channel.length)
    for (let index = 0; index < channel.length; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      result[index] = clamp((channel[index] ?? 0) * gain, -1, 1)
    }
    return result
  })
  return {
    pcm: { sampleRate: pcm.sampleRate, channels, duration: pcm.duration },
    gainDb: 20 * Math.log10(gain),
  }
}

/** The frozen WAV writer keeps mono as mono and folds extra channels to two. */
export const channelsForWav = (pcm: PcmAudio): ReadonlyArray<Float32Array> => {
  const first = pcm.channels[0]
  if (first === undefined) throw new MediaInputError("There is no audio to encode.")
  if (pcm.channels.length === 1) return [first]
  return [first, pcm.channels[1] ?? first]
}

const asciiBytes = (value: string): Uint8Array =>
  Uint8Array.from(value, (character) => character.charCodeAt(0))

export const encodeWav = (pcm: PcmAudio, signal?: AbortSignal): Uint8Array<ArrayBuffer> => {
  const channels = channelsForWav(pcm)
  const channelCount = channels.length
  const frameCount = channels[0]?.length ?? 0
  const dataSize = frameCount * channelCount * 2
  const bytes = new Uint8Array(44 + dataSize)
  const view = new DataView(bytes.buffer)
  bytes.set(asciiBytes("RIFF"), 0)
  view.setUint32(4, 36 + dataSize, true)
  bytes.set(asciiBytes("WAVE"), 8)
  bytes.set(asciiBytes("fmt "), 12)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channelCount, true)
  view.setUint32(24, pcm.sampleRate, true)
  view.setUint32(28, pcm.sampleRate * channelCount * 2, true)
  view.setUint16(32, channelCount * 2, true)
  view.setUint16(34, 16, true)
  bytes.set(asciiBytes("data"), 36)
  view.setUint32(40, dataSize, true)
  let offset = 44
  for (let frame = 0; frame < frameCount; frame += 1) {
    if (frame % 32_768 === 0) checkAbort(signal)
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = clamp(channels[channel]?.[frame] ?? 0, -1, 1)
      view.setInt16(offset, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true)
      offset += 2
    }
  }
  return bytes
}

export const audioFile = (name: string, pcm: PcmAudio, signal?: AbortSignal): File =>
  new File([encodeWav(pcm, signal)], name, { type: "audio/wav" })

export const audioSummary = (
  action: string,
  source: File,
  output: File,
  pcm: PcmAudio,
  range: AudioRange,
): string =>
  [
    `${action} ${source.name}`,
    `Range: ${timecode(range.start)} – ${timecode(range.end)} (${(range.end - range.start).toFixed(1)} s)`,
    `Format: ${fmt.number(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)} · 16-bit PCM`,
    `Output: ${output.name} (${fmt.bytes(output.size)})`,
  ].join("\n")
