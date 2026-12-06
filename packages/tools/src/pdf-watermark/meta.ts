import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TEXT = "DRAFT"
const DEFAULT_COLOR = "#B23A2E"
const DEFAULT_OUTPUT_NAME = "watermarked.pdf"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const hexOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined) return fallback
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  return digits === undefined ? fallback : `#${digits}`
}

/**
 * Replaces the frozen Paper Stamp page. The text, angle, opacity, size and
 * colour options keep their old ids and ranges, and the fitting loop is the
 * same one the old page used.
 */
export const meta = defineMeta({
  id: "pdf-watermark",
  kind: "job",
  icon: "stamp",
  fields: {
    text: F.text("Watermark text", DEFAULT_TEXT, { placeholder: DEFAULT_TEXT }),
    angle: F.number("Angle", 45, {
      min: -90,
      max: 90,
      step: 1,
      unit: "°",
      hint: "45° is a rising diagonal; 0° is horizontal.",
    }),
    opacity: F.number("Opacity", 20, { min: 1, max: 100, step: 1, unit: "%" }),
    size: F.number("Text size", 64, { min: 8, max: 300, step: 1, unit: "pt" }),
    color: F.color("Ink color", DEFAULT_COLOR),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Stamp",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-watermark",
      name: "Add Watermark",
      description: "Stamp text across every page at the angle, size and opacity you choose.",
      category: "pdf",
      keywords: ["add watermark", "pdf watermark", "stamp pdf", "draft watermark"],
      copy: {
        example: "DRAFT · 45° · 20% opacity",
        howTo: [
          "Drop the PDF you want to stamp",
          "Type the watermark text and tune the angle, size and opacity",
          "Stamp, then download the marked PDF",
        ],
        faq: [
          {
            q: "Can I remove the watermark later?",
            a: "Only by going back to the original file. The stamped export is a new PDF.",
          },
          {
            q: "What if the text is wider than the page?",
            a: "It is scaled down on that page until the rotated text fits inside the margin.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    text: options["text"] ?? DEFAULT_TEXT,
    angle: clamp(numberOption(options["angle"], 45), -90, 90),
    opacity: clamp(numberOption(options["opacity"], 20), 1, 100),
    size: clamp(numberOption(options["size"], 64), 8, 300),
    color: hexOption(options["color"], DEFAULT_COLOR),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
