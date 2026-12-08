import { resamplePcm } from "../_shared/audio.ts"
import { clamp, type PcmAudio } from "../_shared/media.ts"

const MAX_RATE = 48_000

const checkAbort = (signal?: AbortSignal): void => {
  if (signal?.aborted === true) throw new DOMException("The job was cancelled.", "AbortError")
}

const foldChannels = (pcm: PcmAudio, target: number): ReadonlyArray<Float32Array> => {
  if (target === 1) {
    const mono =
      pcm.channels.length === 1
        ? (pcm.channels[0] ?? new Float32Array(0))
        : averageChannels(pcm.channels)
    return [mono]
  }
  const left = pcm.channels[0] ?? new Float32Array(0)
  const right = pcm.channels[1] ?? left
  return [left, right]
}

const averageChannels = (channels: ReadonlyArray<Float32Array>): Float32Array => {
  const length = channels[0]?.length ?? 0
  const result = new Float32Array(length)
  for (let index = 0; index < length; index += 1) {
    let total = 0
    for (const channel of channels) total += channel[index] ?? 0
    result[index] = total / Math.max(1, channels.length)
  }
  return result
}

export interface JoinedAudio {
  readonly pcm: PcmAudio
  readonly trackDurations: ReadonlyArray<number>
  readonly targetRate: number
  readonly channels: number
  readonly gapSeconds: number
  readonly gainDb: number
}

/**
 * Resample every track to one rate, fold to mono or stereo, and concatenate
 * with silence between tracks. Normalisation is one gain on the joined result,
 * never a per-track gain, so the relative level is preserved.
 */
export const joinPcm = (
  tracks: ReadonlyArray<PcmAudio>,
  gapSeconds: number,
  normalize: boolean,
  signal?: AbortSignal,
): JoinedAudio => {
  if (tracks.length === 0) throw new Error("There are no tracks to join.")
  const targetRate = Math.min(
    MAX_RATE,
    Math.max(1, ...tracks.map((track) => Math.round(track.sampleRate))),
  )
  const targetChannels = tracks.some((track) => track.channels.length >= 2) ? 2 : 1
  const gapFrames = Math.max(0, Math.round(clamp(gapSeconds, 0, 10) * targetRate))
  const prepared = tracks.map((track) => {
    checkAbort(signal)
    const resampled = resamplePcm(track, targetRate, signal)
    return foldChannels(resampled, targetChannels)
  })
  const totalFrames =
    prepared.reduce((sum, channels) => sum + (channels[0]?.length ?? 0), 0) +
    Math.max(0, prepared.length - 1) * gapFrames
  const output = Array.from({ length: targetChannels }, () => new Float32Array(totalFrames))
  let offset = 0
  for (const [trackIndex, channels] of prepared.entries()) {
    const length = channels[0]?.length ?? 0
    for (let index = 0; index < length; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      for (let channel = 0; channel < targetChannels; channel += 1) {
        output[channel]![offset + index] = channels[channel]?.[index] ?? 0
      }
    }
    offset += length
    if (trackIndex < prepared.length - 1) offset += gapFrames
  }
  let peak = 0
  for (const channel of output) {
    for (let index = 0; index < channel.length; index += 1) {
      if (index % 65_536 === 0) checkAbort(signal)
      const magnitude = Math.abs(channel[index] ?? 0)
      if (magnitude > peak) peak = magnitude
    }
  }
  let gainDb = 0
  if (normalize && peak > 1e-6) {
    const target = 10 ** (-1 / 20)
    const gain = target / peak
    gainDb = 20 * Math.log10(gain)
    for (const channel of output) {
      for (let index = 0; index < channel.length; index += 1) {
        if (index % 65_536 === 0) checkAbort(signal)
        channel[index] = clamp((channel[index] ?? 0) * gain, -1, 1)
      }
    }
  }
  return {
    pcm: { sampleRate: targetRate, channels: output, duration: totalFrames / targetRate },
    trackDurations: tracks.map((track) => track.duration),
    targetRate,
    channels: targetChannels,
    gapSeconds: gapFrames / targetRate,
    gainDb,
  }
}
