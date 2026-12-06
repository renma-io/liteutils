import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Sound Lift page. Start and end keep their ids, defaults
 * and 0.1-second steps; end 0 still means "the rest of the soundtrack".
 */
export const meta = defineMeta({
  id: "extract-audio",
  kind: "job",
  icon: "waveform",
  fields: {
    start: F.number("Start", 0, { min: 0, step: 0.1, unit: "s" }),
    end: F.number("End", 0, {
      min: 0,
      step: 0.1,
      unit: "s",
      hint: "Use 0 to take the rest of the soundtrack.",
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
  primaryAction: "Extract",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "extract-audio",
      name: "Audio Extractor",
      description: "Pull the soundtrack out of a video, or trim any audio, and save it as WAV.",
      category: "media",
      keywords: ["extract audio from video", "video to wav", "save soundtrack", "mp4 audio"],
      copy: {
        example: "interview.mp4, 00:05–00:20 → interview.wav",
        howTo: [
          "Drop a video or an audio file",
          "Set a start and end, or leave 0 to keep the whole track",
          "Extract, then download the WAV",
        ],
        faq: [
          {
            q: "Can I trim while extracting?",
            a: "Yes. Set the start and end in seconds; an end of 0 takes everything after the start.",
          },
          {
            q: "Is the video kept?",
            a: "No. Only the new WAV is written; the original video stays untouched on your device.",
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
