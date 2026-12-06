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
 * Replaces the frozen Clip Resize page. Width, height, frame rate and quality
 * keep their old ids, defaults and ranges; odd sizes become even for encoding.
 */
export const meta = defineMeta({
  id: "video-resize",
  kind: "job",
  icon: "waveform",
  fields: {
    width: F.number("Width", 320, { min: 16, max: 3840, step: 2, unit: "px" }),
    height: F.number("Height", 180, { min: 16, max: 2160, step: 2, unit: "px" }),
    fps: F.number("Frame rate", 24, {
      min: 1,
      max: 60,
      step: 1,
      unit: "fps",
      hint: "Higher frame rates keep motion smoother and make larger files.",
    }),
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
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "video",
  primaryAction: "Resize",
  produces: { type: "files", tokens: ["video"], arity: "one" },
  presets: [
    {
      slug: "video-resize",
      name: "Video Resizer",
      description:
        "Scale a clip down or up to exact pixel dimensions while keeping its soundtrack.",
      category: "media",
      keywords: ["resize video", "scale video", "change video size", "video dimensions"],
      copy: {
        example: "1920×1080 → 1280×720",
        howTo: [
          "Drop the clip you want to scale",
          "Enter the output width and height",
          "Resize, then download the new file",
        ],
        faq: [
          {
            q: "Does resizing reduce the file size?",
            a: "Usually, but the bitrate and codec matter more than the pixel count alone.",
          },
          {
            q: "Why are odd sizes rounded down?",
            a: "Video encoders expect even frame dimensions, so an odd number is reduced by one pixel.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    width: clamp(Math.round(numberOption(options["width"], 320)), 16, 3840),
    height: clamp(Math.round(numberOption(options["height"], 180)), 16, 2160),
    fps: clamp(Math.round(numberOption(options["fps"], 24)), 1, 60),
    quality: qualityOption(options["quality"]),
  }),
})
