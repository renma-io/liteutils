import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { audioFile, decodePcm } from "../_shared/audio.ts"
import {
  catchMediaInput,
  channelLabel,
  requireMedia,
  timecode,
  withSuffix,
  type PcmAudio,
} from "../_shared/media.ts"
import {
  assertAudioDuration,
  convertChannels,
  MAX_SPEED,
  MAX_TEMPO,
  MIN_SPEED,
  MIN_TEMPO,
  pitchShiftPcm,
  removeSilencePcm,
  resampleLinear,
  reversePcm,
  tempoShiftPcm,
  type ChannelMode,
} from "./dsp.ts"

type AudioValues = ValuesOf<typeof meta.fields>

export interface ProcessedAudio {
  readonly pcm: PcmAudio
  readonly action: string
  readonly detail: string
  readonly suffix: string
  readonly note: string
  readonly removedSeconds?: number
  readonly gaps?: number
}

const signed = (value: number): string => `${value > 0 ? "+" : ""}${value}`
const percent = (value: number): string => `${Number.isInteger(value) ? value : value.toFixed(0)}%`

/**
 * The pure operation switch, kept outside the decode step so the Node suite
 * can exercise every branch with deterministic sine PCM. The browser job below
 * supplies decoded Web Audio samples and writes the returned PCM as WAV.
 */
export const processAudioPcm = (
  pcm: PcmAudio,
  values: AudioValues,
  signal?: AbortSignal,
): ProcessedAudio => {
  assertAudioDuration(pcm, signal)
  switch (values.op) {
    case "pitch": {
      const output = pitchShiftPcm(pcm, values.semitones, signal)
      const rate = 2 ** (values.semitones / 12)
      return {
        pcm: output,
        action: "Shifted pitch in",
        detail: `Pitch: ${signed(values.semitones)} semitones (${rate.toFixed(2)}×) · duration kept`,
        suffix: "-pitch",
        note: "Overlap-add grains keep the duration fixed. ±12 semitones is the quality cap.",
      }
    }
    case "speed": {
      const factor = Math.min(MAX_SPEED, Math.max(MIN_SPEED, values.speed / 100))
      const output = resampleLinear(pcm, factor, signal)
      return {
        pcm: output,
        action: "Changed speed of",
        detail: `Speed: ${percent(values.speed)} (${factor.toFixed(2)}×) · pitch follows`,
        suffix: "-speed",
        note: "Linear resampling changes the duration and the pitch together, like a tape.",
      }
    }
    case "tempo": {
      const factor = Math.min(MAX_TEMPO, Math.max(MIN_TEMPO, values.tempo / 100))
      const output = tempoShiftPcm(pcm, factor, signal)
      return {
        pcm: output,
        action: "Changed tempo of",
        detail: `Tempo: ${percent(values.tempo)} (${factor.toFixed(2)}×) · pitch kept`,
        suffix: "-tempo",
        note: "Overlap-add time stretching keeps the pitch. 50–200% is the clean range.",
      }
    }
    case "silence": {
      const result = removeSilencePcm(pcm, values.threshold, values.minSilence, signal)
      return {
        pcm: result.pcm,
        action: "Removed silence from",
        detail:
          result.removedSeconds > 0
            ? `Silence: ${result.removedSeconds.toFixed(1)} s removed in ${result.gaps} gap${result.gaps === 1 ? "" : "s"}`
            : `Silence: none longer than ${values.minSilence.toFixed(2)} s`,
        suffix: "-silence-removed",
        note: "Runs below the threshold and at least the minimum length are joined out.",
        removedSeconds: result.removedSeconds,
        gaps: result.gaps,
      }
    }
    case "reverse": {
      const output = reversePcm(pcm, signal)
      return {
        pcm: output,
        action: "Reversed",
        detail: "Reverse: whole clip, sample for sample · duration kept",
        suffix: "-reversed",
        note: "Every channel is reversed independently, so the stereo timing stays aligned.",
      }
    }
    case "channels": {
      const mode: ChannelMode = values.channelMode
      const output = convertChannels(pcm, mode, signal)
      return {
        pcm: output,
        action: "Converted channels in",
        detail: `Channels: ${pcm.channels.length} -> ${output.channels.length} (${mode})`,
        suffix: mode === "mono" ? "-mono" : "-stereo",
        note:
          mode === "mono"
            ? "Mono is an equal average of every input channel; out-of-phase parts can cancel."
            : "Stereo duplicates a mono source, so it is dual mono rather than a wider image.",
      }
    }
    default: {
      const exhaustive: never = values.op
      return exhaustive
    }
  }
}

const run = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: AudioValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose an audio file to process.")
  progress(3, "Reading audio")
  const pcm = await decodePcm(file, undefined, {
    signal,
    progress: (fraction) => progress(5 + Math.round(fraction * 42), "Decoding audio"),
  })

  progress(52, "Processing audio")
  const processed = processAudioPcm(pcm, input.values, signal)

  if (input.values.op === "silence" && (processed.removedSeconds ?? 0) === 0) {
    const message = `No quiet run of at least ${input.values.minSilence.toFixed(2)} s was found below ${input.values.threshold} dB. Lower the threshold or shorten the minimum gap.`
    return {
      primaryText: `No silence to remove from ${file.name}. ${message}`,
      blocks: [
        B.notice("warn", "No silence to remove.", message),
        B.stats([
          ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
          ["Duration", timecode(pcm.duration)],
          ["Threshold", `${input.values.threshold} dB`],
          ["Minimum gap", `${input.values.minSilence.toFixed(2)} s`],
        ]),
      ],
    }
  }

  progress(82, "Writing WAV")
  const output = audioFile(withSuffix(file.name, processed.suffix, "wav"), processed.pcm, signal)
  progress(100, "Done")

  const primaryText = [
    `${processed.action} ${file.name}`,
    `Duration: ${timecode(pcm.duration)} -> ${timecode(processed.pcm.duration)}`,
    processed.detail,
    `Format: ${fmt.number(processed.pcm.sampleRate, 0)} Hz · ${channelLabel(processed.pcm.channels.length)} · 16-bit PCM`,
    `Output: ${output.name} (${fmt.bytes(output.size)})`,
    processed.note,
  ].join("\n")

  return {
    primaryText,
    blocks: [
      B.file(output.name, "audio/wav", output),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        ["Duration", `${timecode(pcm.duration)} -> ${timecode(processed.pcm.duration)}`],
        ["Processing", processed.detail],
        [
          "Format",
          `${fmt.number(processed.pcm.sampleRate, 0)} Hz · ${channelLabel(processed.pcm.channels.length)} · 16-bit PCM`,
        ],
        ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
      ]),
    ],
  }
}

/**
 * Web Audio decoding and the sample loops touch browser APIs, so all six
 * presets stay on the main thread. The processing itself is the same pure PCM
 * code the Node suite drives with sine fixtures.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not process this audio", async () =>
      run(input, ctx.progress, ctx.signal),
    ),
})
