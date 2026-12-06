import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLORS = 6

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Palette Pull page. The old `colors` id, default 6 and
 * 2–6 range are preserved; the output becomes swatches plus CSS variables.
 */
export const meta = defineMeta({
  id: "image-palette",
  kind: "job",
  icon: "palette",
  fields: {
    colors: F.number("Colors", DEFAULT_COLORS, {
      min: 2,
      max: 6,
      step: 1,
      control: "slider",
      hint: "Up to six CSS-ready swatches.",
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
  primaryAction: "Pull palette",
  produces: { type: "text", format: "css" },
  presets: [
    {
      slug: "image-palette",
      name: "Palette from Image",
      description: "Pull up to six dominant colors from a photo and copy the CSS.",
      category: "images",
      alsoIn: ["design"],
      keywords: ["image palette", "color extractor", "palette from photo", "css colors"],
      copy: {
        example: "beach.jpg → #0B3D5C, #E7D7B8, #F4A261",
        howTo: [
          "Drop the photo you want to sample",
          "Choose how many colors to pull",
          "Copy a swatch or the ready CSS variables",
        ],
        faq: [
          {
            q: "How are the colors chosen?",
            a: "The image is reduced to a 200 px preview, grouped into color buckets, then distinct buckets are picked by area.",
          },
          {
            q: "Why are there fewer colors than asked?",
            a: "A flat image may not contain enough distinct colors to fill every slot.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    colors: Math.round(clamp(numberOption(options["colors"], DEFAULT_COLORS), 2, 6)),
  }),
})
