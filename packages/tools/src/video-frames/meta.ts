import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_WIDTH = 640
const DEFAULT_COUNT = 6
const DEFAULT_INTERVAL = 1
const DEFAULT_COLUMNS = 3

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const isFormat = (value: string | undefined): value is "png" | "jpeg" =>
  value === "png" || value === "jpeg"

export const meta = defineMeta({
  id: "video-frames",
  kind: "job",
  icon: "film",
  fields: {
    focus: F.choice(
      "Output",
      "frames",
      [
        ["frames", "Individual frames"],
        ["sheet", "Contact sheet"],
      ],
      { control: "select" },
    ),
    start: F.number("Start", 0, {
      min: 0,
      step: 0.1,
      unit: "s",
      hint: "The first frame is taken at this time.",
    }),
    interval: F.number("Interval", DEFAULT_INTERVAL, {
      min: 0.1,
      max: 60,
      step: 0.1,
      unit: "s",
      hint: "Time between frames. The number of frames is capped below.",
    }),
    count: F.number("Frames", DEFAULT_COUNT, {
      min: 1,
      max: 48,
      step: 1,
      hint: "Fewer frames are produced when the video ends first.",
    }),
    width: F.number("Frame width", DEFAULT_WIDTH, {
      min: 32,
      max: 1920,
      step: 2,
      unit: "px",
      hint: "Height follows the video aspect ratio.",
    }),
    format: F.choice(
      "Format",
      "png",
      [
        ["png", "PNG"],
        ["jpeg", "JPEG"],
      ],
      { control: "segmented" },
    ),
    quality: F.number("JPEG quality", 88, {
      min: 10,
      max: 100,
      step: 1,
      unit: "%",
      visibleWhen: { field: "format", is: ["jpeg"] },
    }),
    columns: F.number("Sheet columns", DEFAULT_COLUMNS, {
      min: 1,
      max: 8,
      step: 1,
      visibleWhen: { field: "focus", is: ["sheet"] },
    }),
    background: F.color("Sheet background", "#FFFFFF", {
      visibleWhen: { field: "focus", is: ["sheet"] },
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
  primaryAction: "Extract frames",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "video-frames",
      name: "Video Frame Extractor",
      description:
        "Pull still frames out of a video at a chosen start, interval and size, ready to download.",
      category: "media",
      keywords: ["video frame extractor", "extract frames", "video screenshot", "still frame"],
      defaults: {
        focus: "frames",
        start: 0,
        interval: DEFAULT_INTERVAL,
        count: DEFAULT_COUNT,
        width: DEFAULT_WIDTH,
        format: "png",
        quality: 88,
      },
      locked: { focus: "frames" },
      copy: {
        example: "00:00, 00:01, 00:02 … → six PNG stills",
        howTo: [
          "Drop an MP4, WebM or MOV clip",
          "Choose the start time, interval, frame count and width",
          "Extract, then download each still",
        ],
        faq: [
          {
            q: "Why did I get fewer frames than I asked for?",
            a: "The start time and interval are followed until the video ends. A two-second clip with a one-second interval can only hold a couple of timestamps, so the tool stops there instead of repeating the last frame.",
          },
          {
            q: "Does it keep the sound?",
            a: "No. Each output is a still image. Use a trim or audio-extraction tool when the soundtrack is the part you need.",
          },
        ],
      },
    },
    {
      slug: "video-thumbnails",
      name: "Video Thumbnails",
      description:
        "Build one contact sheet of frames from a video, with a chosen grid, interval and background.",
      category: "media",
      keywords: ["video thumbnails", "contact sheet", "video preview sheet", "thumbnail grid"],
      defaults: {
        focus: "sheet",
        start: 0,
        interval: 2,
        count: 6,
        width: 480,
        format: "png",
        quality: 88,
        columns: DEFAULT_COLUMNS,
        background: "#FFFFFF",
      },
      locked: { focus: "sheet" },
      copy: {
        example: "six frames → a 3 × 2 contact sheet",
        howTo: [
          "Drop the video you want to preview",
          "Set the interval, frame count, frame width and number of columns",
          "Make the sheet, then download the single image",
        ],
        faq: [
          {
            q: "What is a contact sheet for?",
            a: "It puts several moments into one image, which is handy for choosing a thumbnail, reviewing a clip or sharing a quick storyboard without sending the video.",
          },
          {
            q: "Can I use a transparent sheet background?",
            a: "No. The sheet is painted with the chosen background colour first, and the output is a PNG. A solid colour keeps the grid easy to read.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    focus: options["focus"] === "sheet" ? "sheet" : "frames",
    start: Math.max(0, numberOption(options["start"], 0)),
    interval: Math.min(60, Math.max(0.1, numberOption(options["interval"], DEFAULT_INTERVAL))),
    count: Math.min(48, Math.max(1, Math.round(numberOption(options["count"], DEFAULT_COUNT)))),
    width: Math.min(1920, Math.max(32, Math.round(numberOption(options["width"], DEFAULT_WIDTH)))),
    format: isFormat(options["format"]) ? options["format"] : "png",
    quality: Math.min(100, Math.max(10, Math.round(numberOption(options["quality"], 88)))),
    columns: Math.min(
      8,
      Math.max(1, Math.round(numberOption(options["columns"], DEFAULT_COLUMNS))),
    ),
    background: options["background"] ?? "#FFFFFF",
  }),
})
