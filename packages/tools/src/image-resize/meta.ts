import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_WIDTH = 800
const DEFAULT_HEIGHT = 600
const DEFAULT_PERCENT = 50

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

/**
 * Replaces the frozen Snapshot Resize page. The field ids and defaults keep
 * the old page's option names, so saved recipes migrate through
 * `legacyOptions`.
 */
export const meta = defineMeta({
  id: "image-resize",
  kind: "job",
  icon: "resize",
  fields: {
    mode: F.choice(
      "Resize by",
      "pixels",
      [
        ["pixels", "Pixels"],
        ["percent", "Percent"],
      ],
      { control: "segmented" },
    ),
    width: F.number("Width", DEFAULT_WIDTH, { min: 1, step: 1, unit: "px" }),
    height: F.number("Height", DEFAULT_HEIGHT, { min: 1, step: 1, unit: "px" }),
    percent: F.number("Scale", DEFAULT_PERCENT, {
      min: 1,
      max: 400,
      step: 1,
      unit: "%",
      hint: "Used when Resize by is Percent.",
    }),
    lockAspect: F.toggle("Lock aspect ratio", true),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: true,
    min: 1,
  },
  sample: "image",
  primaryAction: "Resize",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "image-resize",
      name: "Image Resizer",
      description: "Resize by pixels or percentage with the aspect ratio locked.",
      category: "images",
      keywords: ["resize image", "image resizer", "scale image", "change image size"],
      featured: true,
      copy: {
        example: "4000×3000 → 1600×1200",
        howTo: [
          "Drop the photos you want to resize",
          "Choose pixels or a percentage and, optionally, unlock the aspect ratio",
          "Run, then download each resized image",
        ],
        faq: [
          {
            q: "Will resizing sharpen a blurry photo?",
            a: "No. It only changes the dimensions; use a sharpening tool afterwards if the source needs it.",
          },
          {
            q: "Does the output keep the original folder?",
            a: "A stack keeps the folder layout around the resolved file, and the resized image keeps the original name with its new size appended.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: options["mode"] === "percent" ? "percent" : "pixels",
    width: numberOption(options["width"], DEFAULT_WIDTH),
    height: numberOption(options["height"], DEFAULT_HEIGHT),
    percent: numberOption(options["percent"], DEFAULT_PERCENT),
    lockAspect: booleanOption(options["lockAspect"], true),
  }),
})
