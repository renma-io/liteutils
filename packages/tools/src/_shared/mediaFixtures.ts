import type { JobContext } from "@liteutils/toolkit"
import type { PcmAudio } from "./media.ts"

/** Test-only builders for the media suite; nothing here enters the app bundle. */

export const context = (): JobContext => ({
  signal: new AbortController().signal,
  progress: () => undefined,
})

export const textFile = (name = "notes.txt", text = "not media"): File =>
  new File([text], name, { type: "text/plain" })

export const sinePcm = (
  options: {
    readonly sampleRate?: number
    readonly seconds?: number
    readonly frequency?: number
    readonly amplitude?: number
    readonly channels?: number
  } = {},
): PcmAudio => {
  const sampleRate = options.sampleRate ?? 8_000
  const seconds = options.seconds ?? 0.1
  const frequency = options.frequency ?? 440
  const amplitude = options.amplitude ?? 0.5
  const channelCount = options.channels ?? 1
  const length = Math.max(1, Math.round(sampleRate * seconds))
  const channels = Array.from({ length: channelCount }, (_, channelIndex) => {
    const samples = new Float32Array(length)
    for (let index = 0; index < length; index += 1) {
      samples[index] =
        Math.sin((index / sampleRate) * Math.PI * 2 * frequency) *
        amplitude *
        (1 - channelIndex * 0.1)
    }
    return samples
  })
  return { sampleRate, channels, duration: length / sampleRate }
}

const ascii = (value: string): Uint8Array =>
  Uint8Array.from(value, (character) => character.charCodeAt(0))

/** A small independent PCM writer so the WAV parser test does not use itself. */
export const wavBytesFromPcm = (pcm: PcmAudio): Uint8Array<ArrayBuffer> => {
  const channelCount = Math.max(1, Math.min(2, pcm.channels.length))
  const frameCount = pcm.channels[0]?.length ?? 0
  const dataSize = frameCount * channelCount * 2
  const bytes = new Uint8Array(44 + dataSize)
  const view = new DataView(bytes.buffer)
  bytes.set(ascii("RIFF"), 0)
  view.setUint32(4, 36 + dataSize, true)
  bytes.set(ascii("WAVE"), 8)
  bytes.set(ascii("fmt "), 12)
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channelCount, true)
  view.setUint32(24, pcm.sampleRate, true)
  view.setUint32(28, pcm.sampleRate * channelCount * 2, true)
  view.setUint16(32, channelCount * 2, true)
  view.setUint16(34, 16, true)
  bytes.set(ascii("data"), 36)
  view.setUint32(40, dataSize, true)
  let offset = 44
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = Math.max(-1, Math.min(1, pcm.channels[channel]?.[frame] ?? 0))
      view.setInt16(offset, Math.round(sample < 0 ? sample * 0x8000 : sample * 0x7fff), true)
      offset += 2
    }
  }
  return bytes
}

export const wavFile = (name = "tone.wav", pcm: PcmAudio = sinePcm()): File =>
  new File([wavBytesFromPcm(pcm)], name, { type: "audio/wav" })

export const riffWaveHeader = (
  bytes: Uint8Array,
):
  | {
      readonly riff: string
      readonly wave: string
      readonly format: number
      readonly channels: number
      readonly sampleRate: number
      readonly bits: number
      readonly dataSize: number
    }
  | undefined => {
  if (bytes.length < 44) return undefined
  const text = (offset: number, length: number) =>
    String.fromCharCode(...bytes.subarray(offset, offset + length))
  if (text(0, 4) !== "RIFF" || text(8, 4) !== "WAVE") return undefined
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  return {
    riff: text(0, 4),
    wave: text(8, 4),
    format: view.getUint16(20, true),
    channels: view.getUint16(22, true),
    sampleRate: view.getUint32(24, true),
    bits: view.getUint16(34, true),
    dataSize: view.getUint32(40, true),
  }
}
