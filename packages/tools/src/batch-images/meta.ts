import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ARCHIVE = "batch-images.zip"
const DEFAULT_FORMAT = "webp"
const DEFAULT_MAX_WIDTH = 1600
const DEFAULT_QUALITY = 80
const FORMATS = ["webp", "jpeg", "png"] as const
type BatchFormat = (typeof FORMATS)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const formatOption = (value: string | undefined, fallback: BatchFormat): BatchFormat => {
  if (value === undefined) return fallback
  const normal = value.toLowerCase()
  if (normal === "jpg" || normal === "jpeg") return "jpeg"
  return normal === "webp" || normal === "png" ? normal : fallback
}

/**
 * Replaces the frozen Batch Snapshot page. The archive name, format, maximum
 * width and quality ids/defaults are the old desk form's.
 */
export const meta = defineMeta({
  id: "batch-images",
  kind: "job",
  icon: "archive",
  fields: {
    archiveName: F.text("Archive name", DEFAULT_ARCHIVE, {
      hint: "A .zip extension is added when you leave it off.",
    }),
    format: F.choice(
      "Output format",
      DEFAULT_FORMAT,
      [
        ["webp", "WebP"],
        ["jpeg", "JPEG"],
        ["png", "PNG"],
      ],
      { control: "segmented" },
    ),
    maxWidth: F.number("Maximum width", DEFAULT_MAX_WIDTH, {
      min: 16,
      max: 10_000,
      step: 16,
      unit: "px",
      hint: "Images are scaled down to fit. Smaller images are not enlarged.",
    }),
    quality: F.number("Quality", DEFAULT_QUALITY, {
      min: 1,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Used by WebP and JPEG. PNG stays lossless.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: true,
    min: 1,
  },
  sample: "image",
  primaryAction: "Process",
  produces: { type: "files", tokens: ["zip"], arity: "one" },
  presets: [
    {
      slug: "batch-images",
      name: "Batch Image Processor",
      description: "Resize, convert and compress a batch of images into one tidy ZIP.",
      category: "images",
      alsoIn: ["files"],
      keywords: ["batch image converter", "bulk resize images", "batch compress", "image zip"],
      copy: {
        example: "50 PNGs → WebP 80% → images.zip",
        howTo: [
          "Drop two or more images",
          "Pick a format, maximum width and quality",
          "Process the batch, then download the ZIP",
        ],
        faq: [
          {
            q: "What happens to a file the browser cannot read?",
            a: "It is listed as skipped; every other image still finishes.",
          },
          {
            q: "Are the output names unique?",
            a: "Yes. Repeated names gain a number so nothing is overwritten in the ZIP.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    archiveName: options["archiveName"] ?? DEFAULT_ARCHIVE,
    format: formatOption(options["format"], DEFAULT_FORMAT),
    maxWidth: clamp(Math.round(numberOption(options["maxWidth"], DEFAULT_MAX_WIDTH)), 16, 10_000),
    quality: clamp(Math.round(numberOption(options["quality"], DEFAULT_QUALITY)), 1, 100),
  }),
})
