import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_OUTPUT_NAME = "images.pdf"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const choiceOption = <V extends string>(
  value: string | undefined,
  fallback: V,
  allowed: ReadonlyArray<V>,
): V => {
  if (value === undefined) return fallback
  return allowed.includes(value as V) ? (value as V) : fallback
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
 * Replaces the frozen Photo to Paper page. Page sizes, orientation, fit,
 * margin, background and the A4/Letter dimensions are the old ones; the
 * worker cannot decode SVG through an image element, so this job runs main.
 */
export const meta = defineMeta({
  id: "images-to-pdf",
  kind: "job",
  icon: "image",
  fields: {
    pageSize: F.choice(
      "Page size",
      "a4",
      [
        ["fit", "Fit to each image"],
        ["a4", "A4"],
        ["letter", "Letter"],
      ],
      { control: "segmented" },
    ),
    orientation: F.choice(
      "Orientation",
      "auto",
      [
        ["auto", "Auto"],
        ["portrait", "Portrait"],
        ["landscape", "Landscape"],
      ],
      { control: "segmented" },
    ),
    fit: F.choice(
      "Image fit",
      "contain",
      [
        ["contain", "Contain"],
        ["cover", "Cover"],
      ],
      { control: "segmented" },
    ),
    margin: F.number("Margin", 24, { min: 0, max: 120, step: 1, unit: "pt" }),
    background: F.color("Page background", "#FFFFFF"),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".bmp", ".svg"],
    multiple: true,
    min: 1,
  },
  sample: "image",
  primaryAction: "Combine",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "images-to-pdf",
      name: "Images to PDF",
      description:
        "Combine photos and images into one PDF with your page size, orientation and fit.",
      category: "pdf",
      keywords: ["images to pdf", "jpg to pdf", "photo to pdf", "png to pdf"],
      copy: {
        example: "receipt-1.jpg + receipt-2.jpg → receipts.pdf",
        howTo: [
          "Drop one or more images",
          "Choose the page size, orientation and how each image fits",
          "Combine, then download the PDF",
        ],
        faq: [
          {
            q: "Does image quality change?",
            a: "PNG and JPEG bytes are embedded directly. Other formats are rasterized once so every page can hold them.",
          },
          {
            q: "Can I reorder the pages?",
            a: "Yes. Images become pages in the order shown on the file cards; drag them before combining.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    pageSize: choiceOption(options["pageSize"], "a4", ["fit", "a4", "letter"]),
    orientation: choiceOption(options["orientation"], "auto", ["auto", "portrait", "landscape"]),
    fit: choiceOption(options["fit"], "contain", ["contain", "cover"]),
    margin: clamp(numberOption(options["margin"], 24), 0, 120),
    background: hexOption(options["background"], "#FFFFFF"),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
