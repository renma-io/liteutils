import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Sound Trim page as a workspace. Start and end keep
 * their ids, defaults and 0.1-second steps; end 0 still means "the rest of the
 * audio", and the output stays a WAV at the source sample rate.
 */
export const meta = defineMeta({
  id: "audio-trimmer",
  kind: "workspace",
  icon: "waveform",
  fields: {
    start: F.number("Start", 0, { min: 0, step: 0.1, unit: "s" }),
    end: F.number("End", 0, {
      min: 0,
      step: 0.1,
      unit: "s",
      hint: "Use 0 to keep everything after the start.",
    }),
  },
  accepts: {
    tokens: ["audio", "video"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "audio",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "audio-trimmer",
      name: "Audio Trimmer",
      description: "Cut a section of audio and save it as WAV.",
      category: "media",
      keywords: ["trim audio", "cut audio", "audio trimmer", "trim wav", "clip audio"],
      defaults: { start: 0, end: 0 },
      copy: {
        example: "00:05–00:20 → voice.wav",
        howTo: [
          "Drop an audio file, or a video with a soundtrack",
          "Set a start and end, or leave the end at 0 to keep the rest",
          "Trim, then download the WAV",
        ],
        faq: [
          {
            q: "Does it keep the sample rate?",
            a: "Yes.",
          },
          {
            q: "Is the audio recompressed?",
            a: "No. The selected samples are written into an uncompressed 16-bit WAV.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    start: Math.max(0, numberOption(options["start"], 0)),
    end: Math.max(0, numberOption(options["end"], 0)),
  }),
})
