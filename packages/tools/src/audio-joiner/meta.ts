import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Sequential joining only. Every track is decoded locally, resampled to one
 * common rate and written as one 16-bit WAV; the order of the staged files is
 * the play order.
 */
export const meta = defineMeta({
  id: "audio-joiner",
  kind: "job",
  icon: "merge",
  fields: {
    gap: F.number("Gap between tracks", 0, {
      min: 0,
      max: 10,
      step: 0.1,
      unit: "s",
      hint: "Insert silence between tracks; 0 joins them back to back.",
    }),
    normalize: F.toggle("Normalise the result", false, {
      hint: "Raise the joined peak to −1 dBFS so quiet and loud tracks share one level.",
    }),
    outputName: F.text("Output name", "joined.wav"),
  },
  accepts: {
    tokens: ["audio"],
    mimes: ["audio/*"],
    extensions: [".mp3", ".wav", ".m4a", ".ogg", ".oga", ".opus", ".flac", ".aac", ".weba"],
    multiple: true,
    min: 2,
    max: 20,
  },
  sample: "audio",
  primaryAction: "Join audio",
  produces: { type: "files", tokens: ["audio"], arity: "one" },
  presets: [
    {
      slug: "audio-joiner",
      name: "Audio Joiner",
      description:
        "Join two or more audio files in order into one WAV, with an optional gap and peak normalisation.",
      category: "media",
      keywords: [
        "audio joiner",
        "join audio",
        "merge audio files",
        "combine mp3",
        "concatenate audio",
      ],
      copy: {
        example: "intro.mp3 + interview.wav + outro.mp3 → one joined.wav in that order",
        howTo: [
          "Drop two or more audio files in play order",
          "Set a gap and choose whether to normalise the result",
          "Join, then download the WAV",
        ],
        faq: [
          {
            q: "Does it keep the original format?",
            a: "No. The joined file is 16-bit PCM WAV so any browser can decode it later. Re-encode to MP3 or AAC in another tool when you need a smaller delivery file.",
          },
          {
            q: "What happens to different sample rates?",
            a: "Every track is resampled to one common rate, capped at 48 kHz. Stereo wins when any input has two channels; mono tracks are duplicated to both sides so the timeline stays aligned.",
          },
          {
            q: "Does normalisation change every track separately?",
            a: "No. It runs once on the joined result, so the relative level between tracks is preserved and only the overall peak is lifted to −1 dBFS.",
          },
        ],
      },
    },
  ],
})
