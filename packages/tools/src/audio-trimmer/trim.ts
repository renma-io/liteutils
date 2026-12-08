import { B, fmt, type Result } from "@liteutils/toolkit"
import { audioFile, audioSummary, decodePcm, slicePcm } from "../_shared/audio.ts"
import {
  channelLabel,
  requireMedia,
  resolveRange,
  type PcmAudio,
  withSuffix,
} from "../_shared/media.ts"

export interface TrimInput {
  readonly start: number
  readonly end: number
  readonly mode?: "trim" | "fade" | "volume"
  readonly fadeIn?: number
  readonly fadeOut?: number
  readonly volume?: number
}

export interface EditedPcm {
  readonly pcm: PcmAudio
  readonly fadeIn: number
  readonly fadeOut: number
  readonly volume: number
}

/**
 * Scale the sliced samples for the fade and volume presets. A neutral edit
 * returns the original object, so the trim preset stays byte-for-byte on the
 * old path. Peaks are clipped to the float range the WAV writer expects.
 */
export const applyGainAndFades = (pcm: PcmAudio, input: TrimInput): EditedPcm => {
  const span = pcm.duration
  const fadeIn = Math.min(span, Math.max(0, input.fadeIn ?? 0))
  const fadeOut = Math.min(span, Math.max(0, input.fadeOut ?? 0))
  const volume = Math.min(200, Math.max(0, input.volume ?? 100)) / 100
  if (fadeIn === 0 && fadeOut === 0 && volume === 1) {
    return { pcm, fadeIn, fadeOut, volume: volume * 100 }
  }
  const rate = pcm.sampleRate
  const inSamples = Math.round(fadeIn * rate)
  const outSamples = Math.round(fadeOut * rate)
  const channels = pcm.channels.map((channel) => {
    const result = new Float32Array(channel.length)
    const last = Math.max(1, channel.length - 1)
    for (let index = 0; index < channel.length; index += 1) {
      let gain = volume
      if (inSamples > 0 && index < inSamples) gain *= index / inSamples
      if (outSamples > 0 && index >= channel.length - outSamples) {
        gain *= Math.max(0, (last - index) / outSamples)
      }
      const sample = (channel[index] ?? 0) * gain
      result[index] = Math.max(-1, Math.min(1, sample))
    }
    return result
  })
  return {
    pcm: { sampleRate: pcm.sampleRate, channels, duration: span },
    fadeIn,
    fadeOut,
    volume: volume * 100,
  }
}

/** A compact peak envelope for the editor; pure, so the test suite can call it. */
export const waveformPeaks = (pcm: PcmAudio, bars = 160): ReadonlyArray<number> => {
  const count = Math.max(1, Math.round(bars))
  const length = pcm.channels[0]?.length ?? 0
  if (length === 0) return Array.from({ length: count }, () => 0)
  const peaks: number[] = []
  for (let bar = 0; bar < count; bar += 1) {
    const from = Math.floor((bar * length) / count)
    const to = Math.max(from + 1, Math.floor(((bar + 1) * length) / count))
    let peak = 0
    for (let index = from; index < to; index += 1) {
      let sample = 0
      for (const channel of pcm.channels) {
        sample += Math.abs(channel[index] ?? 0)
      }
      sample /= Math.max(1, pcm.channels.length)
      if (sample > peak) peak = sample
    }
    peaks.push(Math.min(1, peak))
  }
  return peaks
}

export const trimAudioFile = async (
  file: File,
  values: TrimInput,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  requireMedia([file], "Choose an audio file to trim.")
  progress?.(3, "Reading audio")
  const pcm = await decodePcm(file, undefined, {
    ...(signal === undefined ? {} : { signal }),
    progress: (fraction) => progress?.(5 + Math.round(fraction * 45), "Decoding audio"),
  })
  const range = resolveRange(pcm.duration, values.start, values.end)
  progress?.(60, "Cutting the audio")
  const clipped = slicePcm(pcm, range)
  progress?.(70, "Applying level and fades")
  const edited = applyGainAndFades(clipped, values)
  const mode = values.mode ?? "trim"
  const suffix = mode === "fade" ? "-fade" : mode === "volume" ? "-volume" : "-trim"
  const action = mode === "fade" ? "Faded" : mode === "volume" ? "Adjusted" : "Trimmed"
  progress?.(80, "Writing WAV")
  const output = audioFile(withSuffix(file.name, suffix, "wav"), edited.pcm, signal)
  const stats: Array<readonly [string, string]> = [
    ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
    [
      "Range",
      `${range.start.toFixed(1)} – ${range.end.toFixed(1)} s · ${(range.end - range.start).toFixed(1)} s`,
    ],
  ]
  if (mode === "fade") {
    stats.push(["Fade in / out", `${edited.fadeIn.toFixed(1)} s / ${edited.fadeOut.toFixed(1)} s`])
  }
  if (mode === "volume") stats.push(["Volume", `${Math.round(edited.volume)}%`])
  stats.push(
    [
      "Format",
      `${fmt.number(edited.pcm.sampleRate, 0)} Hz · ${channelLabel(edited.pcm.channels.length)} · 16-bit PCM`,
    ],
    ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
  )
  progress?.(100, "Done")
  return {
    blocks: [B.file(output.name, "audio/wav", output), B.stats(stats)],
    primaryText: audioSummary(action, file, output, edited.pcm, range),
  }
}
