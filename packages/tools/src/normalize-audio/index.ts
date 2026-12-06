import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { audioFile, audioSummary, decodePcm, normalizePcm, peakOf } from "../_shared/audio.ts"
import {
  catchMediaInput,
  channelLabel,
  requireMedia,
  timecode,
  withSuffix,
} from "../_shared/media.ts"

type NormalizeAudioValues = ValuesOf<typeof meta.fields>

const normalizeAudio = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: NormalizeAudioValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose an audio file to normalize.")
  progress(3, "Reading audio")
  const pcm = await decodePcm(file, undefined, {
    signal,
    progress: (fraction) => progress(5 + Math.round(fraction * 40), "Decoding audio"),
  })

  progress(48, "Measuring the peak")
  const peakBefore = peakOf(pcm, signal)
  progress(55, "Applying gain")
  const result = normalizePcm(pcm, input.values.targetPeak, signal)
  progress(70, "Writing WAV")
  const output = audioFile(withSuffix(file.name, "-normalized", "wav"), result.pcm, signal)
  progress(100, "Done")

  const range = { start: 0, end: result.pcm.duration }
  return {
    blocks: [
      B.file(output.name, "audio/wav", output),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Duration", timecode(result.pcm.duration)],
        [
          "Peak",
          `${(20 * Math.log10(peakBefore)).toFixed(1)} dBFS → ${input.values.targetPeak.toFixed(1)} dBFS`,
        ],
        ["Gain", `${result.gainDb >= 0 ? "+" : ""}${result.gainDb.toFixed(1)} dB`],
        [
          "Format",
          `${fmt.number(result.pcm.sampleRate, 0)} Hz · ${channelLabel(result.pcm.channels.length)} · 16-bit PCM`,
        ],
      ]),
    ],
    primaryText: [
      audioSummary("Normalized", file, output, result.pcm, range),
      `Peak: ${(20 * Math.log10(peakBefore)).toFixed(1)} dBFS → ${input.values.targetPeak.toFixed(1)} dBFS (gain ${result.gainDb >= 0 ? "+" : ""}${result.gainDb.toFixed(1)} dB)`,
      "Normalization applies gain only; the shape and tone of the audio do not change.",
    ].join("\n"),
  }
}

/** Web Audio decoding and the sample loop stay on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not normalize this audio", async () =>
      normalizeAudio(input, ctx.progress, ctx.signal),
    ),
})
