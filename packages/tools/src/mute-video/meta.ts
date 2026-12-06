import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_QUALITY = "medium"
const QUALITIES = ["high", "medium", "low"] as const
type Quality = (typeof QUALITIES)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const qualityOption = (value: string | undefined): Quality =>
  QUALITIES.find((quality) => quality === value?.trim()) ?? DEFAULT_QUALITY

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Silent Clip page. Quality and frame rate keep their old
 * ids, defaults and ranges; the output re-records the clip without audio.
 */
export const meta = defineMeta({
  id: "mute-video",
  kind: "job",
  icon: "waveform",
  fields: {
    quality: F.choice(
      "Quality",
      DEFAULT_QUALITY,
      [
        ["high", "High"],
        ["medium", "Medium"],
        ["low", "Low"],
      ],
      { hint: "Higher quality records a larger file." },
    ),
    fps: F.number("Frame rate", 30, {
      min: 1,
      max: 60,
      step: 1,
      unit: "fps",
      hint: "Higher frame rates keep motion smoother and make larger files.",
    }),
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "video",
  primaryAction: "Mute",
  produces: { type: "files", tokens: ["video"], arity: "one" },
  presets: [
    {
      slug: "mute-video",
      name: "Video Muter",
      description: "Make a silent copy of a clip, re-recorded in this tab without its audio track.",
      category: "media",
      keywords: ["mute video", "remove audio from video", "silent clip", "video without sound"],
      copy: {
        example: "clip.mp4 → clip-muted.mp4",
        howTo: [
          "Drop the video you want to silence",
          "Pick the output quality and frame rate",
          "Mute it, then download the new file",
        ],
        faq: [
          {
            q: "Does it remove the audio track?",
            a: "Yes. The new recording is made from video frames only, so it has no sound.",
          },
          {
            q: "Is the original changed?",
            a: "No. The muted clip is a new file; your original video stays as it was.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    quality: qualityOption(options["quality"]),
    fps: clamp(Math.round(numberOption(options["fps"], 30)), 1, 60),
  }),
})
