import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { audioFile, decodePcm } from "../_shared/audio.ts"
import {
  catchMediaInput,
  channelLabel,
  mediaInputError,
  requireMedia,
  timecode,
  type PcmAudio,
} from "../_shared/media.ts"
import { joinPcm } from "./join.ts"

type JoinerValues = ValuesOf<typeof meta.fields>

const wavName = (requested: string, fallback: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : fallback}.wav`
}

const join = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: JoinerValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length < 2) {
    return mediaInputError("Choose at least two audio files to join.")
  }
  const tracks: Array<{ readonly file: File; readonly pcm: PcmAudio }> = []
  for (const [index, file] of input.files.entries()) {
    requireMedia([file], "Choose audio files to join.")
    progress(3 + Math.round((index / input.files.length) * 55), `Decoding ${file.name}`)
    const pcm = await decodePcm(file, undefined, {
      signal,
      progress: (fraction) =>
        progress(
          3 + Math.round(((index + fraction * 0.8) / input.files.length) * 55),
          `Decoding ${file.name}`,
        ),
    })
    tracks.push({ file, pcm })
  }
  progress(64, "Joining tracks")
  const joined = joinPcm(
    tracks.map((track) => track.pcm),
    input.values.gap,
    input.values.normalize,
    signal,
  )
  progress(84, "Writing WAV")
  const name = wavName(input.values.outputName, "joined")
  const output = audioFile(name, joined.pcm, signal)
  progress(100, "Done")
  const gainLabel = input.values.normalize
    ? joined.gainDb === 0
      ? "no gain needed"
      : `${joined.gainDb >= 0 ? "+" : ""}${joined.gainDb.toFixed(1)} dB`
    : "off"
  return {
    blocks: [
      B.file(output.name, "audio/wav", output),
      B.stats([
        ["Tracks", String(tracks.length)],
        ["Duration", timecode(joined.pcm.duration)],
        ["Sample rate", `${fmt.number(joined.targetRate, 0)} Hz`],
        ["Channels", channelLabel(joined.channels)],
        ["Gap", `${joined.gapSeconds.toFixed(2)} s`],
        ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
      ]),
      B.table(
        ["Track", "Duration", "Source rate", "Channels", "Gap after"],
        tracks.map((track, index) => [
          track.file.name,
          timecode(track.pcm.duration),
          `${fmt.number(track.pcm.sampleRate, 0)} Hz`,
          channelLabel(track.pcm.channels.length),
          index === tracks.length - 1 ? "—" : `${joined.gapSeconds.toFixed(2)} s`,
        ]),
      ),
    ],
    primaryText: [
      `Joined ${tracks.length} tracks into ${name}`,
      `Duration: ${timecode(joined.pcm.duration)} · ${fmt.number(joined.targetRate, 0)} Hz · ${channelLabel(joined.channels)}`,
      `Gap: ${joined.gapSeconds.toFixed(2)} s · normalisation: ${gainLabel}`,
      `Source: ${tracks.map((track) => track.file.name).join(" + ")}`,
      `Output: ${output.name} (${fmt.bytes(output.size)})`,
    ].join("\n"),
  }
}

/** Web Audio decoding and the WAV writer keep the join on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not join these audio files", async () =>
      join(input, ctx.progress, ctx.signal),
    ),
})
