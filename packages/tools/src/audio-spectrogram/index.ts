import { B, defineJob, fmt, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { decodePcm, peakOf } from "../_shared/audio.ts"
import {
  catchMediaInput,
  channelLabel,
  createCanvas,
  context2d,
  requireMedia,
  timecode,
} from "../_shared/media.ts"
import { encodeCanvas } from "../_shared/image.ts"
import { spectrogramPixels, type ColorScheme } from "./spectrum.ts"

type SpectrogramValues = ValuesOf<typeof meta.fields>

const pngName = (requested: string): string => {
  const stem = requested
    .trim()
    .replace(/\.[a-z0-9]+$/iu, "")
    .trim()
  return `${stem.length > 0 ? stem : "spectrogram"}.png`
}

const downmix = (channels: ReadonlyArray<Float32Array>): Float32Array => {
  const first = channels[0] ?? new Float32Array(0)
  if (channels.length === 1) return first
  const output = new Float32Array(first.length)
  for (let index = 0; index < first.length; index += 1) {
    let total = 0
    for (const channel of channels) total += channel[index] ?? 0
    output[index] = total / channels.length
  }
  return output
}

const render = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: SpectrogramValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = requireMedia(input.files, "Choose an audio file to draw.")
  progress(4, "Decoding audio")
  const pcm = await decodePcm(file, undefined, {
    signal,
    progress: (fraction) => progress(4 + Math.round(fraction * 46), "Decoding audio"),
  })
  const samples = downmix(pcm.channels)
  const peak = peakOf(pcm, signal)
  progress(55, "Computing the spectrum")
  const spectrogram = spectrogramPixels(
    samples,
    {
      width: input.values.width,
      height: input.values.height,
      fftSize: Number(input.values.fftSize),
      sampleRate: pcm.sampleRate,
      maxFrequency: Math.min(input.values.maxFrequency, pcm.sampleRate / 2),
      gainDb: input.values.gain,
      scheme: input.values.scheme as ColorScheme,
    },
    signal,
  )
  progress(88, "Encoding PNG")
  const canvas = createCanvas(spectrogram.width, spectrogram.height)
  context2d(canvas).putImageData(
    new ImageData(spectrogram.pixels, spectrogram.width, spectrogram.height),
    0,
    0,
  )
  const encoded = await encodeCanvas(canvas, "png")
  const name = pngName(input.values.outputName)
  const output = new File([encoded.blob], name, { type: "image/png" })
  progress(100, "Done")
  const blocks: Array<Block> = [
    B.file(name, "image/png", output),
    B.stats([
      ["Duration", timecode(pcm.duration)],
      ["Image", `${spectrogram.width} × ${spectrogram.height} px`],
      ["FFT", `${spectrogram.fftSize} samples`],
      ["Frequency", `0 – ${(spectrogram.maxFrequency / 1000).toFixed(1)} kHz`],
      ["Audio", `${fmt.number(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)}`],
    ]),
  ]
  if (peak < 1e-6) {
    blocks.push(
      B.notice(
        "warn",
        "This file is silent",
        "The spectrogram is a flat floor because every decoded sample is near zero.",
      ),
    )
  }
  return {
    blocks,
    primaryText: [
      `Rendered a spectrogram of ${file.name}`,
      `Duration: ${timecode(pcm.duration)} · ${fmt.number(pcm.sampleRate, 0)} Hz · ${channelLabel(pcm.channels.length)}`,
      `Image: ${spectrogram.width} × ${spectrogram.height} px · FFT ${spectrogram.fftSize} · 0–${(spectrogram.maxFrequency / 1000).toFixed(1)} kHz · ${input.values.scheme}`,
      `Output: ${name} (${fmt.bytes(output.size)})`,
    ].join("\n"),
  }
}

/** Web Audio decoding, the FFT and canvas encoding keep this job on the main thread. */
export default defineJob(meta, {
  runsIn: "main",
  run: (input, ctx) =>
    catchMediaInput(ctx.signal, "Could not render this spectrogram", async () =>
      render(input, ctx.progress, ctx.signal),
    ),
})
