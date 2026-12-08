import { F, defineMeta } from "@liteutils/toolkit"

/**
 * The metadata row is a text-producing job. It shares the video reader with
 * the frame tools but declares `produces: text`, so the planner never hands a
 * PDF or an image tool a metadata report.
 */
export const meta = defineMeta({
  id: "video-inspector",
  kind: "job",
  icon: "film",
  fields: {
    includeTimes: F.toggle("Include frame timings", true, {
      hint: "Show a few evenly spaced timestamps for scrubbing.",
    }),
  },
  accepts: {
    tokens: ["video"],
    mimes: ["video/*"],
    extensions: [".mp4", ".webm", ".mov", ".m4v", ".ogv", ".mkv"],
    multiple: false,
    min: 1,
  },
  sample: "video",
  primaryAction: "Inspect",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "video-inspector",
      name: "Video Metadata",
      description:
        "Read a video's duration, frame size, aspect ratio and file facts locally, with optional timings.",
      category: "media",
      keywords: ["video metadata", "video inspector", "video duration", "video resolution"],
      defaults: { includeTimes: true },
      copy: {
        example: "a 12-second 1920×1080 clip → duration, ratio and timings",
        howTo: [
          "Drop an MP4, WebM or MOV clip",
          "Keep frame timings on if you want scrub points",
          "Read the local report; nothing is uploaded",
        ],
        faq: [
          {
            q: "Does it read the codec or bitrate?",
            a: "Not yet. The browser's video element exposes duration and frame size reliably; codec details need a container parser that is deliberately not part of this local page.",
          },
          {
            q: "Why is the duration rounded?",
            a: "The browser reports a floating-point duration. The report shows one decimal place, which is enough for scrubbing and trim planning.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    includeTimes: options["includeTimes"] === "false" ? false : true,
  }),
})
