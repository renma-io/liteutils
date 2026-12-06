import { B, defineJob, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { decodePcm, peakOf } from "../_shared/audio.ts"
import {
  abortIfNeeded,
  canvasBlob,
  catchMediaInput,
  channelLabel,
  clamp,
  context2d,
  createCanvas,
  requireMedia,
  timecode,
  withSuffix,
} from "../_shared/media.ts"

type AudioWaveformValues = ValuesOf<typeof meta.fields>

const renderWaveform = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: AudioWaveformValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose an audio file to draw.")
  progress(3, "Reading audio")
  const pcm = await decodePcm(file, undefined, {
    signal,
    progress: (fraction) => progress(5 + Math.round(fraction * 40), "Decoding audio"),
  })
  const width = clamp(Math.round(input.values.width), 200, 4000)
  const height = clamp(Math.round(input.values.height), 80, 2000)
  const { color, background, transparent } = input.values

  progress(50, "Drawing the waveform")
  const canvas = createCanvas(width, height)
  const context = context2d(canvas)
  if (!transparent) {
    context.fillStyle = background
    context.fillRect(0, 0, width, height)
  }
  context.fillStyle = color

  const sampleCount = pcm.channels[0]?.length ?? 0
  const middle = height / 2
  const amplitude = height / 2 - 2
  for (let column = 0; column < width; column += 1) {
    if (column % 64 === 0) abortIfNeeded(signal)
    const startIndex = Math.floor((column * sampleCount) / width)
    const endIndex = Math.min(
      sampleCount,
      Math.max(startIndex + 1, Math.floor(((column + 1) * sampleCount) / width)),
    )
    let low = 0
    let high = 0
    for (let channel = 0; channel < pcm.channels.length; channel += 1) {
      const samples = pcm.channels[channel]
      if (samples === undefined) continue
      for (let index = startIndex; index < endIndex; index += 1) {
        const value = samples[index] ?? 0
        if (value < low) low = value
        if (value > high) high = value
      }
    }
    const top = middle - high * amplitude
    const bottom = middle - low * amplitude
    context.fillRect(column, top, 1, Math.max(1, bottom - top))
    if (column % 128 === 0) {
      progress(50 + Math.round((column / width) * 40), "Drawing the waveform")
    }
  }

  progress(92, "Writing PNG")
  const blob = await canvasBlob(canvas)
  const output = new File([blob], withSuffix(file.name, "-waveform", "png"), {
    type: "image/png",
  })
  const peak = peakOf(pcm, signal)
  progress(100, "Done")

  return {
    blocks: [
      B.file(output.name, "image/png", output),
      B.stats([
        ["Size", `${width} × ${height} px`],
        ["Background", transparent ? "Transparent" : background],
        [
          "Audio",
          `${timecode(pcm.duration)} · ${fmt.number(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)}`,
        ],
        ["Peak", peak > 0 ? `${(20 * Math.log10(peak)).toFixed(1)} dBFS` : "-∞ dBFS"],
      ]),
    ],
    primaryText: [
      `Rendered ${file.name}`,
      `Size: ${width} × ${height} px · ${transparent ? "transparent" : background} background`,
      `Audio: ${timecode(pcm.duration)} · ${fmt.number(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)}`,
      `Peak: ${peak > 0 ? (20 * Math.log10(peak)).toFixed(1) : "-∞"} dBFS`,
      `Output: ${output.name} (${fmt.bytes(output.size)})`,
    ].join("\n"),
  }
}

/** Canvas drawing and Web Audio decoding keep this job on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not draw this waveform", async () =>
      renderWaveform(input, ctx.progress, ctx.signal),
    ),
})
