import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ANGLE = 90

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the frozen Snapshot Rotate page as a standalone job. Rotation stays
 * out of the future photo-editor workspace: it is a one-shot file transform
 * with the old angle and flip option ids, so saved recipes keep working.
 */
export const meta = defineMeta({
  id: "image-rotate",
  kind: "job",
  icon: "rotate",
  fields: {
    angle: F.number("Angle", DEFAULT_ANGLE, {
      min: -360,
      max: 360,
      step: 1,
      unit: "°",
      hint: "Positive turns clockwise.",
    }),
    flipHorizontal: F.toggle("Flip horizontal", false),
    flipVertical: F.toggle("Flip vertical", false),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Rotate",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-rotate",
      name: "Image Rotator",
      description: "Rotate a photo by any angle or flip it horizontally and vertically.",
      category: "images",
      keywords: ["rotate image", "flip image", "straighten photo", "image rotation"],
      copy: {
        example: "90° clockwise + flip horizontal",
        howTo: [
          "Drop the image you want to rotate",
          "Enter an angle and choose any flips",
          "Rotate, then download the new image",
        ],
        faq: [
          {
            q: "Does rotation lose quality?",
            a: "PNG output stays lossless; JPEG and WebP are encoded once at high quality.",
          },
          {
            q: "Can I straighten a crooked scan?",
            a: "Yes. Enter the small correction angle you need; the canvas grows to fit the result.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    angle: clamp(numberOption(options["angle"], DEFAULT_ANGLE), -360, 360),
    flipHorizontal: booleanOption(options["flipHorizontal"], false),
    flipVertical: booleanOption(options["flipVertical"], false),
  }),
})
