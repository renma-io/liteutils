import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLORS = 6

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const includeOption = (value: string | undefined): "css" | "table" =>
  value === "table" ? "table" : "css"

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
    include: F.choice(
      "Details",
      "css",
      [
        ["css", "CSS variables"],
        ["table", "CSS + value table"],
      ],
      {
        control: "segmented",
        hint: "The table adds each swatch's HEX, RGB, HSL and share of the image.",
      },
    ),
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
    {
      slug: "color-extractor",
      name: "Color Extractor",
      description:
        "Extract the colors from an image as HEX, RGB and HSL values, with copy-ready CSS variables.",
      category: "images",
      alsoIn: ["design"],
      keywords: [
        "color extractor",
        "extract colors from image",
        "image colors",
        "hex rgb hsl",
        "color palette",
      ],
      defaults: { colors: DEFAULT_COLORS, include: "table" },
      copy: {
        example: "beach.jpg → #0B3D5C, #E7D7B8, #F4A261 with RGB, HSL and area share",
        howTo: [
          "Drop the image you want to sample",
          "Choose how many colors to extract",
          "Copy the swatches, the value table or the CSS variables",
        ],
        faq: [
          {
            q: "What is the difference from Palette from Image?",
            a: "Both sample the same dominant buckets. Color Extractor also lists each swatch as RGB and HSL with its share of the image, so a design handoff does not need a second conversion step.",
          },
          {
            q: "Are transparent pixels counted?",
            a: "No. Pixels below half alpha are ignored, so a cut-out logo reports the colours you can actually see.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    colors: Math.round(clamp(numberOption(options["colors"], DEFAULT_COLORS), 2, 6)),
    include: includeOption(options["include"]),
  }),
})
