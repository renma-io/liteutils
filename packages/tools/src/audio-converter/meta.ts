import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_SAMPLE_RATE = "keep"
const SAMPLE_RATES = ["keep", "22050", "44100", "48000"] as const
type SampleRateChoice = (typeof SAMPLE_RATES)[number]

const sampleRateOption = (value: string | undefined): SampleRateChoice =>
  SAMPLE_RATES.find((rate) => rate === value?.trim()) ?? DEFAULT_SAMPLE_RATE

/**
 * Replaces the frozen Sound Convert page. The sample-rate choices, their ids
 * and the "keep" default survive for saved recipes; output stays 16-bit WAV.
 */
export const meta = defineMeta({
  id: "audio-converter",
  kind: "job",
  icon: "waveform",
  fields: {
    sampleRate: F.choice(
      "Sample rate",
      DEFAULT_SAMPLE_RATE,
      [
        ["keep", "Keep source"],
        ["22050", "22,050 Hz"],
        ["44100", "44,100 Hz"],
        ["48000", "48,000 Hz"],
      ],
      { hint: "Keep source uses the file's own rate when the browser can read it." },
    ),
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "audio",
  primaryAction: "Convert",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "audio-converter",
      name: "Audio Converter",
      description: "Convert MP3, M4A, Ogg, FLAC or a video soundtrack into a plain 16-bit WAV.",
      category: "media",
      keywords: ["convert audio to wav", "mp3 to wav", "m4a to wav", "audio converter"],
      copy: {
        example: "podcast.m4a → podcast.wav",
        howTo: [
          "Drop an audio file or a video with a soundtrack",
          "Choose a sample rate, or keep the source rate",
          "Convert, then download the WAV",
        ],
        faq: [
          {
            q: "Why is the output always WAV?",
            a: "Browsers decode many formats but cannot reliably encode MP3 or M4A, so WAV is the safe local output.",
          },
          {
            q: "Is the audio uploaded?",
            a: "No. The browser decodes and writes the WAV in this tab.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    sampleRate: sampleRateOption(options["sampleRate"]),
  }),
})
