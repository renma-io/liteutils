import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_FORMAT = "webm"
const DEFAULT_QUALITY = "medium"
const FORMATS = ["webm", "mp4"] as const
type OutputFormat = (typeof FORMATS)[number]
const QUALITIES = ["high", "medium", "low"] as const
type Quality = (typeof QUALITIES)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const formatOption = (value: string | undefined): OutputFormat =>
  value?.trim().toLowerCase() === "mp4" ? "mp4" : DEFAULT_FORMAT

const qualityOption = (value: string | undefined): Quality =>
  QUALITIES.find((quality) => quality === value?.trim()) ?? DEFAULT_QUALITY

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Clip Convert page. Output format, quality and frame rate
 * keep their old ids, defaults and ranges; encoding uses the browser recorder.
 */
export const meta = defineMeta({
  id: "video-converter",
  kind: "job",
  icon: "waveform",
  fields: {
    format: F.choice(
      "Output format",
      DEFAULT_FORMAT,
      [
        ["webm", "WebM"],
        ["mp4", "MP4"],
      ],
      { hint: "MP4 recording depends on the browser. WebM is the safest local output." },
    ),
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
  primaryAction: "Convert",
  produces: { type: "files", tokens: ["video"], arity: "one" },
  presets: [
    {
      slug: "video-converter",
      name: "Video Converter",
      description: "Re-encode a clip to WebM or MP4 locally with the browser's own recorder.",
      category: "media",
      keywords: ["video converter", "mp4 to webm", "webm to mp4", "re-encode video"],
      copy: {
        example: "screen.mov → screen.webm",
        howTo: [
          "Drop the video you want to change",
          "Pick WebM or MP4, a quality and a frame rate",
          "Convert, then download the new file",
        ],
        faq: [
          {
            q: "Why is conversion slow?",
            a: "The clip is played and recorded in real time, so encoding takes about as long as the video.",
          },
          {
            q: "Can every browser record MP4?",
            a: "No. MP4 recording depends on the browser's codecs; WebM is the safer local choice.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format: formatOption(options["format"]),
    quality: qualityOption(options["quality"]),
    fps: clamp(Math.round(numberOption(options["fps"], 30)), 1, 60),
  }),
})
