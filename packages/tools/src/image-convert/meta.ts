import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_FORMAT = "webp"
const DEFAULT_QUALITY = 90
const FORMATS = ["webp", "jpeg", "png", "avif"] as const
type ImageFormat = (typeof FORMATS)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const formatOption = (value: string | undefined, fallback: ImageFormat): ImageFormat => {
  if (value === undefined) return fallback
  const normal = value.toLowerCase()
  if (normal === "jpg" || normal === "jpeg") return "jpeg"
  return FORMATS.includes(normal as ImageFormat) ? (normal as ImageFormat) : fallback
}

/**
 * Replaces the frozen Snapshot Convert page. The format and quality ids,
 * defaults and ranges are the old form's, so saved recipes migrate through
 * `legacyOptions`.
 */
export const meta = defineMeta({
  id: "image-convert",
  kind: "job",
  icon: "shuffle",
  fields: {
    format: F.choice(
      "Format",
      DEFAULT_FORMAT,
      [
        ["webp", "WebP"],
        ["jpeg", "JPEG"],
        ["png", "PNG"],
        ["avif", "AVIF"],
      ],
      { control: "segmented" },
    ),
    quality: F.number("Quality", DEFAULT_QUALITY, {
      min: 1,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Applies to JPEG, WebP, and AVIF. PNG is always lossless.",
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
  primaryAction: "Convert",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-convert",
      name: "Image Converter",
      description: "Convert one image to PNG, JPEG, WebP or AVIF and download the new file.",
      category: "images",
      keywords: ["convert image", "png to webp", "jpeg to png", "image format converter"],
      featured: true,
      copy: {
        example: "photo.png → photo.webp",
        howTo: [
          "Drop the image you want to convert",
          "Pick an output format and quality",
          "Convert, then download the new file",
        ],
        faq: [
          {
            q: "Which format should I choose?",
            a: "WebP and AVIF are small for photos; PNG suits flat graphics and transparency.",
          },
          {
            q: "Does converting change the dimensions?",
            a: "No. The pixel width and height stay the same; only the format and compression change.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format:
      options["format"] === undefined ? DEFAULT_FORMAT : formatOption(options["format"], "png"),
    quality: clamp(numberOption(options["quality"], DEFAULT_QUALITY), 1, 100),
  }),
})
