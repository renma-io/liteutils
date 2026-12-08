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
      alsoIn: [],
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
    {
      slug: "batch-compress",
      name: "Batch Compressor",
      description:
        "Re-encode a folder of images as compact WebP files without changing their pixel dimensions.",
      category: "images",
      alsoIn: [],
      keywords: [
        "batch compress images",
        "bulk image compressor",
        "compress folder of photos",
        "webp batch",
      ],
      defaults: {
        archiveName: "compressed-images.zip",
        format: "webp",
        maxWidth: 10_000,
        quality: 70,
      },
      locked: { format: "webp", maxWidth: 10_000 },
      copy: {
        example: "40 JPEGs at quality 70 → compressed-images.zip",
        howTo: [
          "Drop the images you want to shrink",
          "Set the WebP quality; lower is smaller",
          "Process the batch, then download the ZIP",
        ],
        faq: [
          {
            q: "Will the images keep their dimensions?",
            a: "Yes. The maximum width is fixed at 10,000 px for this preset, so only the encoder changes the file size. Use Batch Resize when you also want smaller pixels.",
          },
          {
            q: "Why is the output always WebP?",
            a: "This preset is tuned for the smallest general-purpose result. The main Batch Image Processor lets you choose JPEG or PNG when a site needs those formats.",
          },
        ],
      },
    },
    {
      slug: "batch-convert",
      name: "Batch Converter",
      description:
        "Convert a whole folder of images to WebP, JPEG or PNG and download one organised ZIP.",
      category: "images",
      alsoIn: [],
      keywords: [
        "batch image converter",
        "convert images in bulk",
        "png to webp batch",
        "jpeg folder converter",
      ],
      defaults: {
        archiveName: "converted-images.zip",
        format: "webp",
        maxWidth: 10_000,
        quality: 90,
      },
      locked: { maxWidth: 10_000 },
      copy: {
        example: "A folder of PNG screenshots → converted-images.zip of WebPs",
        howTo: [
          "Drop the images you want to convert",
          "Choose WebP, JPEG or PNG and a quality",
          "Process the batch, then download the ZIP",
        ],
        faq: [
          {
            q: "Does conversion change the image size?",
            a: "No. The pixel width and height stay the same; only the format and encoder change. Use Batch Resize if the images are too large.",
          },
          {
            q: "What happens to transparent pixels in JPEG?",
            a: "JPEG has no alpha channel, so clear areas are flattened onto white rather than turning black.",
          },
        ],
      },
    },
    {
      slug: "batch-resize",
      name: "Batch Resize",
      description:
        "Scale a folder of images down to one maximum width and download every result in a ZIP.",
      category: "images",
      alsoIn: [],
      keywords: [
        "batch resize images",
        "bulk resize photos",
        "resize folder of images",
        "image width batch",
      ],
      defaults: {
        archiveName: "resized-images.zip",
        format: "webp",
        maxWidth: 1280,
        quality: 85,
      },
      copy: {
        example: "A folder of 4000 px photos → 1280 px WebPs in resized-images.zip",
        howTo: [
          "Drop the images you want to resize",
          "Set the maximum width",
          "Process the batch, then download the ZIP",
        ],
        faq: [
          {
            q: "Will small images be enlarged?",
            a: "No. Images narrower than the maximum width keep their original pixels; the limit only scales images down.",
          },
          {
            q: "Does it keep the aspect ratio?",
            a: "Yes. The height follows the width, so the image is never stretched. The result table shows the before and after dimensions for every file.",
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
