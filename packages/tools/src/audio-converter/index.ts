import { B, defineJob, fmt, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { audioFile, audioSummary, decodePcm } from "../_shared/audio.ts"
import {
  catchMediaInput,
  channelLabel,
  requireMedia,
  timecode,
  withSuffix,
} from "../_shared/media.ts"

type AudioConverterValues = ValuesOf<typeof meta.fields>

const convertAudio = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: AudioConverterValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose an audio file to convert.")
  progress(3, "Reading audio")
  const requested = input.values.sampleRate
  const preferred = requested === "keep" ? undefined : Number.parseInt(requested, 10)
  const pcm = await decodePcm(file, preferred, {
    signal,
    progress: (fraction) => progress(5 + Math.round(fraction * 45), "Decoding audio"),
  })

  progress(60, "Writing WAV")
  const output = audioFile(withSuffix(file.name, "", "wav"), pcm, signal)
  progress(100, "Done")

  const range = { start: 0, end: pcm.duration }
  const blocks: Array<Block> = [
    B.file(output.name, "audio/wav", output),
    B.stats([
      ["Source", `${file.name} · ${fmt.bytes(file.size)}`],
      ["Duration", timecode(pcm.duration)],
      [
        "Format",
        `${fmt.number(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)} · 16-bit PCM`,
      ],
      ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
    ]),
  ]

  return {
    blocks,
    primaryText: [
      audioSummary("Converted", file, output, pcm, range),
      "WAV is uncompressed 16-bit PCM. Browsers cannot encode MP3 reliably, so WAV is the safe local output.",
    ].join("\n"),
  }
}

/**
 * Browser decoding and WAV writing touch Web Audio, so this job stays on the
 * main thread and checks the signal between decode, write and cleanup.
 */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not convert this audio", async () =>
      convertAudio(input, ctx.progress, ctx.signal),
    ),
})
