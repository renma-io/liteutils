import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TARGET_PEAK = -1

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Sound Level page. The -1 dB default and the -60 to 0 dB
 * range keep their old meaning for saved recipes.
 */
export const meta = defineMeta({
  id: "normalize-audio",
  kind: "job",
  icon: "waveform",
  fields: {
    targetPeak: F.number("Target peak", DEFAULT_TARGET_PEAK, {
      min: -60,
      max: 0,
      step: 0.5,
      unit: "dB",
      control: "slider",
      hint: "-1 dB leaves a little headroom. 0 dB is the ceiling.",
    }),
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "audio",
  primaryAction: "Normalize",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "normalize-audio",
      name: "Audio Normalizer",
      description: "Raise or lower the whole track so its loudest peak lands on a target level.",
      category: "media",
      keywords: ["normalize audio", "audio peak level", "raise volume", "dbfs"],
      copy: {
        example: "quiet-voice.wav, peak -12 dB → peak -1 dB",
        howTo: [
          "Drop the audio or video whose level you want to fix",
          "Set the target peak in dBFS",
          "Normalize, then download the WAV",
        ],
        faq: [
          {
            q: "Does normalization change the tone?",
            a: "No. It applies one gain value to every sample, so the shape of the waveform stays the same.",
          },
          {
            q: "Will it remove clipping?",
            a: "It cannot repair samples that were already clipped; it only scales the existing audio.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    targetPeak: clamp(numberOption(options["targetPeak"], DEFAULT_TARGET_PEAK), -60, 0),
  }),
})
