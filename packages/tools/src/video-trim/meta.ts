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
 * Replaces the frozen Clip Trim page as a workspace. Start, end, quality and
 * frame-rate ids, defaults and 0.1-second steps stay the old form's; an end of
 * 0 still means "the rest of the clip".
 */
export const meta = defineMeta({
  id: "video-trim",
  kind: "workspace",
  icon: "film",
  fields: {
    start: F.number("Start", 0, { min: 0, step: 0.1, unit: "s" }),
    end: F.number("End", 0, {
      min: 0,
      step: 0.1,
      unit: "s",
      hint: "Use 0 to keep everything after the start.",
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
    fps: F.number("Frame rate", 30, {
      min: 1,
      max: 60,
      step: 1,
      unit: "fps",
      hint: "Higher frame rates keep motion smoother and make larger files.",
    }),
  },
  accepts: {
    tokens: ["video"],
    mimes: ["video/*"],
    extensions: [".mp4", ".webm", ".mov"],
    multiple: false,
    min: 1,
  },
  sample: "video",
  produces: { type: "files", tokens: ["video"], arity: "one" },
  presets: [
    {
      slug: "video-trim",
      name: "Trim Video",
      description: "Cut a section out of a video.",
      category: "media",
      keywords: ["trim video", "cut video", "video trimmer", "clip a video", "shorten video"],
      defaults: { start: 0, end: 0, quality: DEFAULT_QUALITY, fps: 30 },
      copy: {
        example: "00:12–00:38 → clip.mp4",
        howTo: [
          "Drop the video you want to cut",
          "Set a start and end, or leave the end at 0 to keep the rest",
          "Trim, then download the new clip",
        ],
        faq: [
          {
            q: "Is the trim lossless?",
            a: "It re-encodes in the browser; keep the original.",
          },
          {
            q: "Why does trimming take as long as the clip?",
            a: "The browser plays and records the section in real time, so a 20-second cut takes about 20 seconds.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    start: Math.max(0, numberOption(options["start"], 0)),
    end: Math.max(0, numberOption(options["end"], 0)),
    quality: qualityOption(options["quality"]),
    fps: Math.round(clamp(numberOption(options["fps"], 30), 1, 60)),
  }),
})
