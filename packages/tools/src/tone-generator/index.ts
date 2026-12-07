import { B, defineJob, fmt, type Result } from "@liteutils/toolkit"
import { audioFile } from "../_shared/audio.ts"
import { catchMediaInput, channelLabel, timecode } from "../_shared/media.ts"
import { meta } from "./meta.ts"
import { synthesize, type ToneValues } from "./synth.ts"

const generate = (
  values: ToneValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Result => {
  progress(10, "Synthesizing samples")
  const generated = synthesize(values, signal)
  progress(85, "Writing WAV")
  const output = audioFile(generated.fileName, generated.pcm, signal)
  progress(100, "Done")

  const format = `${fmt.number(generated.pcm.sampleRate, 0)} Hz · ${channelLabel(generated.pcm.channels.length)} · 16-bit PCM`
  return {
    primaryText: [
      generated.title,
      `Duration: ${timecode(generated.pcm.duration)} · ${format}`,
      generated.detail,
      `Output: ${output.name} (${fmt.bytes(output.size)})`,
      "Synthesized locally in this tab; no audio is uploaded.",
    ].join("\n"),
    blocks: [
      B.file(output.name, "audio/wav", output),
      B.stats([
        ["Generator", values.mode],
        ["Duration", timecode(generated.pcm.duration)],
        ["Format", format],
        ["Output", `${output.name} · ${fmt.bytes(output.size)}`],
      ]),
    ],
  }
}

/**
 * Every sample is synthesized in the pooled worker, so a long noise or sweep
 * run never blocks the page. The job takes no files: the fields are the whole
 * input and the one WAV is the whole output.
 */
export default defineJob(meta, {
  runsIn: "worker",
  run: (_input, ctx) =>
    catchMediaInput(ctx.signal, "Could not generate this audio", async () =>
      generate(_input.values, ctx.progress, ctx.signal),
    ),
})
