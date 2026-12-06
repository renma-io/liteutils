import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen GIF Frames page. Maximum frames and the video frame rate
 * keep their old ids, defaults and ranges.
 *
 * The job normally produces one ZIP of PNG frames. A one-frame GIF (including
 * the first-frame fallback when this browser has no ImageDecoder) returns that
 * single PNG directly instead; the preset advertises the ZIP because that is
 * the normal output.
 */
export const meta = defineMeta({
  id: "gif-frames",
  kind: "job",
  icon: "waveform",
  fields: {
    maxFrames: F.number("Maximum frames", 120, {
      min: 1,
      max: 600,
      step: 1,
      hint: "Long animations are capped so the ZIP stays manageable.",
    }),
    fps: F.number("Video frame rate", 2, {
      min: 1,
      max: 15,
      step: 1,
      unit: "fps",
      hint: "Only used when the input is a video instead of a GIF.",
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
  primaryAction: "Extract frames",
  produces: { type: "files", tokens: ["zip"], arity: "one" },
  presets: [
    {
      slug: "gif-frames",
      name: "GIF Frame Extractor",
      description: "Split an animated GIF, or a short video, into numbered PNG frames in one ZIP.",
      category: "media",
      keywords: ["gif frames", "extract gif frames", "gif to png", "split animation"],
      copy: {
        example: "loop.gif → frame-001.png, frame-002.png …",
        howTo: [
          "Drop an animated GIF or a short video",
          "Set a frame cap, and a video frame rate if needed",
          "Extract, then download the PNG frames as a ZIP",
        ],
        faq: [
          {
            q: "Why did I get one PNG instead of a ZIP?",
            a: "A one-frame GIF, or a browser that cannot step through GIF frames, returns the single first frame directly.",
          },
          {
            q: "Are the frame times preserved?",
            a: "Frames are numbered in order. The GIF's own delay table is not written into the PNG names.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    maxFrames: clamp(Math.round(numberOption(options["maxFrames"], 120)), 1, 600),
    fps: clamp(Math.round(numberOption(options["fps"], 2)), 1, 15),
  }),
})
