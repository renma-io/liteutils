import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  return normal === "true" || normal === "on" || normal === "1"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Clip to GIF page. Range, frame rate, width and loop keep
 * their old ids, defaults and ranges for saved recipes.
 */
export const meta = defineMeta({
  id: "video-to-gif",
  kind: "job",
  icon: "waveform",
  fields: {
    start: F.number("Start", 0, { min: 0, step: 0.1, unit: "s" }),
    end: F.number("End", 1.5, { min: 0.1, step: 0.1, unit: "s" }),
    fps: F.number("Frames per second", 10, {
      min: 1,
      max: 30,
      step: 1,
      unit: "fps",
      hint: "GIF export is capped at 300 frames.",
    }),
    width: F.number("Width", 320, {
      min: 32,
      max: 1280,
      step: 8,
      unit: "px",
      hint: "Smaller widths make much smaller GIFs.",
    }),
    loop: F.toggle("Loop forever", true),
  },
  accepts: {
    tokens: ["video", "audio"],
    mimes: ["audio/*", "video/*"],
    extensions: [".mp4", ".webm", ".mov", ".mp3", ".wav", ".m4a", ".ogg", ".flac", ".gif"],
    multiple: false,
    min: 1,
  },
  sample: "video",
  primaryAction: "Make GIF",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "video-to-gif",
      name: "Video to GIF",
      description: "Turn a short video section into a looping GIF with a small palette and size.",
      category: "media",
      keywords: ["video to gif", "make a gif", "mp4 to gif", "animated gif"],
      copy: {
        example: "meme.mp4, first 1.5 seconds → meme.gif",
        howTo: [
          "Drop a short video",
          "Choose the range, frame rate and width",
          "Make the GIF, then download it",
        ],
        faq: [
          {
            q: "Why is the GIF so large?",
            a: "GIF stores a limited palette and no inter-frame compression. Shorten the range or lower the width.",
          },
          {
            q: "How many frames can it make?",
            a: "The export stops at 300 frames, so a long range or a high frame rate is capped.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    start: Math.max(0, numberOption(options["start"], 0)),
    end: Math.max(0.1, numberOption(options["end"], 1.5)),
    fps: clamp(Math.round(numberOption(options["fps"], 10)), 1, 30),
    width: clamp(Math.round(numberOption(options["width"], 320)), 32, 1280),
    loop: booleanOption(options["loop"], true),
  }),
})
