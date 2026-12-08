import { B, defineJob, fmt, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { decodePcm } from "../_shared/audio.ts"
import { catchMediaInput, channelLabel, requireMedia, timecode } from "../_shared/media.ts"
import { analyzePcm, dbOf } from "./analysis.ts"

type InspectorValues = ValuesOf<typeof meta.fields>

const dbLabel = (value: number): string =>
  Number.isFinite(value) ? `${value.toFixed(1)} dBFS` : "-∞ dBFS"

const inspect = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: InspectorValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose an audio file to inspect.")
  progress(5, "Decoding audio")
  const pcm = await decodePcm(file, undefined, {
    signal,
    progress: (fraction) => progress(5 + Math.round(fraction * 55), "Decoding audio"),
  })
  progress(65, "Measuring levels")
  const analysis = analyzePcm(pcm, input.values.silenceThreshold, input.values.minSilence, signal)
  const peakDb = dbOf(analysis.peak)
  const rmsDb = dbOf(analysis.rms)
  const silentPercent =
    analysis.duration > 0 ? (analysis.silentSeconds / analysis.duration) * 100 : 0
  const summary = [
    `Audio Inspector · ${file.name}`,
    `Duration: ${timecode(analysis.duration)} · ${fmt.number(analysis.sampleRate, 0)} Hz · ${channelLabel(analysis.channels)}`,
    `Peak: ${dbLabel(peakDb)} · RMS: ${dbLabel(rmsDb)} · crest ${analysis.crest.toFixed(1)}`,
    `DC offset: ${(analysis.dc * 100).toFixed(2)}% · clipped samples: ${analysis.clipped.toLocaleString("en-US")}`,
    `Silence below ${input.values.silenceThreshold} dB: ${analysis.silentRuns} run${analysis.silentRuns === 1 ? "" : "s"} · ${analysis.silentSeconds.toFixed(2)} s (${silentPercent.toFixed(1)}%)`,
    `Source: ${file.type || "unknown type"} · ${fmt.bytes(file.size)}`,
    "",
    "Per channel:",
    ...analysis.channelStats.map(
      (channel) =>
        `  ${channel.channel}. peak ${dbLabel(dbOf(channel.peak))} · RMS ${dbLabel(dbOf(channel.rms))} · DC ${(channel.dc * 100).toFixed(2)}% · zero crossings ${channel.zeroCrossings.toLocaleString("en-US")} · clipped ${channel.clipped}`,
    ),
  ].join("\n")
  progress(100, "Done")
  const blocks: Array<Block> = [
    B.stats([
      ["Duration", timecode(analysis.duration)],
      ["Channels", channelLabel(analysis.channels)],
      ["Sample rate", `${fmt.number(analysis.sampleRate, 0)} Hz`],
      ["Peak", dbLabel(peakDb)],
      ["RMS", dbLabel(rmsDb)],
      ["DC offset", `${(analysis.dc * 100).toFixed(2)}%`],
      ["Clipped", analysis.clipped.toLocaleString("en-US")],
      [
        "Silence",
        `${analysis.silentRuns} run${analysis.silentRuns === 1 ? "" : "s"} · ${analysis.silentSeconds.toFixed(2)} s`,
      ],
    ]),
    B.table(
      ["Channel", "Peak", "RMS", "DC", "Zero crossings", "Clipped"],
      analysis.channelStats.map((channel) => [
        String(channel.channel),
        dbLabel(dbOf(channel.peak)),
        dbLabel(dbOf(channel.rms)),
        `${(channel.dc * 100).toFixed(2)}%`,
        channel.zeroCrossings.toLocaleString("en-US"),
        channel.clipped.toLocaleString("en-US"),
      ]),
    ),
  ]
  if (analysis.peak < 1e-6) {
    blocks.unshift(
      B.notice(
        "warn",
        "This file is silent",
        "Every decoded sample is at or near zero. Check that the source track is not muted before editing it.",
      ),
    )
  }
  return { blocks, primaryText: summary }
}

/** Web Audio decoding runs in the page, so the report stays on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not inspect this audio", async () =>
      inspect(input, ctx.progress, ctx.signal),
    ),
})
