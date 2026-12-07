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
  progress?.(75, "Writing WAV")
  const output = audioFile(withSuffix(file.name, "-trim", "wav"), clipped, signal)
  progress?.(100, "Done")
  return {
    blocks: [
      B.file(output.name, "audio/wav", output),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        [
          "Range",
          `${range.start.toFixed(1)} – ${range.end.toFixed(1)} s · ${(range.end - range.start).toFixed(1)} s`,
        ],
        [
          "Format",
          `${fmt.number(clipped.sampleRate, 0)} Hz · ${channelLabel(clipped.channels.length)} · 16-bit PCM`,
        ],
        ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
      ]),
    ],
    primaryText: audioSummary("Trimmed", file, output, clipped, range),
  }
}
