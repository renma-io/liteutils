import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_FORMAT = "webp"
const DEFAULT_QUALITY = 75
const FORMATS = ["webp", "jpeg", "png"] as const
type CompressFormat = (typeof FORMATS)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const formatOption = (value: string | undefined, fallback: CompressFormat): CompressFormat => {
  if (value === undefined) return fallback
  const normal = value.toLowerCase()
  if (normal === "jpg" || normal === "jpeg") return "jpeg"
  return normal === "png" || normal === "webp" ? normal : fallback
}

/**
 * Replaces the frozen Snapshot Squeeze page. The old form's format and
 * quality ids, defaults and 10–100 range are preserved for saved recipes.
 */
export const meta = defineMeta({
  id: "image-compress",
  kind: "job",
  icon: "compress",
  fields: {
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
    quality: F.number("Quality", DEFAULT_QUALITY, {
      min: 10,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Lower quality makes a smaller file. PNG ignores this slider.",
    }),
    maxSide: F.number("Maximum side", 0, {
      min: 0,
      max: 12_000,
      step: 1,
      unit: "px",
      hint: "0 keeps the original size; otherwise the longer side is scaled down to this limit.",
    }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Compress",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-compress",
      name: "Image Compressor",
      description: "Shrink PNG, JPEG or WebP images and see exactly how many bytes you saved.",
      category: "images",
      keywords: ["compress image", "reduce image size", "image optimizer", "shrink photo"],
      copy: {
        example: "2.4 MB JPEG → 480 KB at 75%",
        howTo: [
          "Drop the image you want to compress",
          "Choose an output format and quality",
          "Compress, then compare the before and after sizes",
        ],
        faq: [
          {
            q: "Does compression lower the dimensions?",
            a: "No. The width and height stay the same; quality and format control the file size.",
          },
          {
            q: "Can I compress several images?",
            a: "Yes. Run them through a Stack to keep one recipe for the whole folder.",
          },
        ],
      },
    },
    {
      slug: "image-optimizer",
      name: "Image Optimizer",
      description:
        "Scale an image down to a maximum side, then encode a compact WebP at the quality you pick.",
      category: "images",
      keywords: [
        "image optimizer",
        "optimize image",
        "webp compressor",
        "resize and compress",
        "max image width",
      ],
      defaults: { format: "webp", quality: 80, maxSide: 2560 },
      locked: { format: "webp" },
      copy: {
        example: "a 6000 × 4000 photo at 2560 px and 80% → a much smaller WebP",
        howTo: [
          "Drop the image you want to optimise",
          "Set the maximum long side and the WebP quality",
          "Optimise, then compare the before and after sizes",
        ],
        faq: [
          {
            q: "Why does the format field disappear?",
            a: "This preset always writes WebP, so the encoder is fixed. Use Image Compressor when you need PNG or JPEG instead.",
          },
          {
            q: "What does a maximum side of 0 mean?",
            a: "It keeps the original dimensions and only re-encodes. The preset starts at 2560 px, which is a practical long side for a web hero image.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format: formatOption(options["format"], DEFAULT_FORMAT),
    quality: clamp(numberOption(options["quality"], DEFAULT_QUALITY), 10, 100),
    maxSide: clamp(Math.round(numberOption(options["maxSide"], 0)), 0, 12_000),
  }),
})
