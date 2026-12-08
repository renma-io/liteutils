import type { PcmAudio } from "../_shared/media.ts"

export interface ChannelStats {
  readonly channel: number
  readonly peak: number
  readonly rms: number
  readonly dc: number
  readonly zeroCrossings: number
  readonly clipped: number
}

export interface AudioAnalysis {
  readonly channels: number
  readonly sampleRate: number
  readonly duration: number
  readonly frames: number
  readonly peak: number
  readonly rms: number
  readonly dc: number
  readonly crest: number
  readonly clipped: number
  readonly silentSeconds: number
  readonly silentRuns: number
  readonly quietSeconds: number
  readonly channelStats: ReadonlyArray<ChannelStats>
}

const dbFor = (value: number): number => (value > 0 ? 20 * Math.log10(value) : -Infinity)

export const dbOf = dbFor

const checkAbort = (signal?: AbortSignal): void => {
  if (signal?.aborted === true) throw new DOMException("The job was cancelled.", "AbortError")
}

const channelStatsFor = (
  samples: Float32Array,
  channel: number,
  signal?: AbortSignal,
): ChannelStats => {
  let peak = 0
  let sum = 0
  let squares = 0
  let clipped = 0
  let zeroCrossings = 0
  let previous = samples[0] ?? 0
  for (let index = 0; index < samples.length; index += 1) {
    if (index % 65_536 === 0) checkAbort(signal)
    const value = samples[index] ?? 0
    const magnitude = Math.abs(value)
    if (magnitude > peak) peak = magnitude
    if (magnitude >= 0.999) clipped += 1
    sum += value
    squares += value * value
    if (index > 0 && value >= 0 !== previous >= 0 && value !== previous) zeroCrossings += 1
    previous = value
  }
  const count = Math.max(1, samples.length)
  return {
    channel,
    peak,
    rms: Math.sqrt(squares / count),
    dc: sum / count,
    zeroCrossings,
    clipped,
  }
}

/**
 * Pure analysis over decoded PCM. A frame is silent only when every channel is
 * below the threshold, so a quiet left channel beside a loud right one is not
 * misreported as dead air.
 */
export const analyzePcm = (
  pcm: PcmAudio,
  silenceThresholdDb: number,
  minSilenceSeconds: number,
  signal?: AbortSignal,
): AudioAnalysis => {
  const frames = pcm.channels[0]?.length ?? 0
  const channelStats = pcm.channels.map((samples, index) =>
    channelStatsFor(samples, index + 1, signal),
  )
  const peak = channelStats.reduce((max, channel) => Math.max(max, channel.peak), 0)
  let squares = 0
  let dc = 0
  for (const samples of pcm.channels) {
    for (let index = 0; index < samples.length; index += 1) {
      const value = samples[index] ?? 0
      squares += value * value
      dc += value
    }
  }
  const count = Math.max(1, frames * Math.max(1, pcm.channels.length))
  const rms = Math.sqrt(squares / count)
  const threshold = 10 ** (Math.max(-120, Math.min(0, silenceThresholdDb)) / 20)
  const minFrames = Math.max(1, Math.round(minSilenceSeconds * pcm.sampleRate))
  let quietFrames = 0
  let runFrames = 0
  let silentRuns = 0
  let silentFrames = 0
  const finishRun = (): void => {
    if (runFrames >= minFrames) {
      silentRuns += 1
      silentFrames += runFrames
    }
    runFrames = 0
  }
  for (let frame = 0; frame < frames; frame += 1) {
    if (frame % 65_536 === 0) checkAbort(signal)
    let quiet = true
    for (const samples of pcm.channels) {
      if (Math.abs(samples[frame] ?? 0) >= threshold) {
        quiet = false
        break
      }
    }
    if (quiet) {
      quietFrames += 1
      runFrames += 1
    } else {
      finishRun()
    }
  }
  finishRun()
  return {
    channels: pcm.channels.length,
    sampleRate: pcm.sampleRate,
    duration: pcm.duration,
    frames,
    peak,
    rms,
    dc: dc / count,
    crest: rms > 0 ? peak / rms : 0,
    clipped: channelStats.reduce((sum, channel) => sum + channel.clipped, 0),
    silentSeconds: silentFrames / pcm.sampleRate,
    silentRuns,
    quietSeconds: quietFrames / pcm.sampleRate,
    channelStats,
  }
}
