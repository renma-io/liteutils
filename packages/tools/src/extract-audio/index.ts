import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { audioFile, audioSummary, decodePcm, slicePcm } from "../_shared/audio.ts"
import {
  catchMediaInput,
  channelLabel,
  isVideoFile,
  requireMedia,
  resolveRange,
  timecode,
  withSuffix,
} from "../_shared/media.ts"

type ExtractAudioValues = ValuesOf<typeof meta.fields>

const extractAudio = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: ExtractAudioValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose a video with a soundtrack.")
  progress(3, "Reading audio")
  const pcm = await decodePcm(file, undefined, {
    signal,
    progress: (fraction) => progress(5 + Math.round(fraction * 45), "Decoding audio"),
  })
  const range = resolveRange(pcm.duration, input.values.start, input.values.end)
  progress(60, "Cutting the soundtrack")
  const clipped = slicePcm(pcm, range)
  progress(70, "Writing WAV")
  const output = audioFile(withSuffix(file.name, "", "wav"), clipped, signal)
  progress(100, "Done")

  return {
    blocks: [
      B.file(output.name, "audio/wav", output),
      B.stats([
        ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
        [
          "Range",
          `${timecode(range.start)} – ${timecode(range.end)} · ${(range.end - range.start).toFixed(1)} s`,
        ],
        [
          "Format",
          `${fmt.number(clipped.sampleRate, 0)} Hz · ${channelLabel(clipped.channels.length)} · 16-bit PCM`,
        ],
        ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
      ]),
    ],
    primaryText: [
      audioSummary("Extracted audio from", file, output, clipped, range),
      isVideoFile(file)
        ? "The video is not kept; only the soundtrack was written."
        : "The sound is copied into a new WAV; the source file is untouched.",
    ].join("\n"),
  }
}

/** Web Audio decoding stays on the main thread; the signal is checked per stage. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not extract audio from this file", async () =>
      extractAudio(input, ctx.progress, ctx.signal),
    ),
})
