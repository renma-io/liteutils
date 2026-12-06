import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TEXT = "© Liteutils"
const DEFAULT_OPACITY = 40
const DEFAULT_CORNER = "bottom-right"
const DEFAULT_SIZE = 5
const CORNERS = ["bottom-right", "bottom-left", "top-right", "top-left", "center"] as const
type Corner = (typeof CORNERS)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const cornerOption = (value: string | undefined, fallback: Corner): Corner => {
  if (value === undefined) return fallback
  return CORNERS.includes(value as Corner) ? (value as Corner) : fallback
}

/**
 * Replaces the frozen Snapshot Stamp page. The option ids, defaults and
 * ranges are the old form's, so saved recipes normalize without a migration.
 */
export const meta = defineMeta({
  id: "image-watermark",
  kind: "job",
  icon: "stamp",
  fields: {
    text: F.text("Watermark text", DEFAULT_TEXT, {
      placeholder: DEFAULT_TEXT,
      hint: "Keep it short so it stays legible on small images.",
    }),
    opacity: F.number("Opacity", DEFAULT_OPACITY, {
      min: 5,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
    }),
    corner: F.choice(
      "Corner",
      DEFAULT_CORNER,
      [
        ["bottom-right", "Bottom right"],
        ["bottom-left", "Bottom left"],
        ["top-right", "Top right"],
        ["top-left", "Top left"],
        ["center", "Center"],
      ],
      { control: "select" },
    ),
    size: F.number("Text size", DEFAULT_SIZE, {
      min: 2,
      max: 15,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Percentage of the image's shorter side.",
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
  primaryAction: "Stamp",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-watermark",
      name: "Image Watermark",
      description: "Stamp text on a photo at the corner, opacity and size you pick.",
      category: "images",
      keywords: ["watermark image", "add watermark", "photo watermark", "stamp photo"],
      copy: {
        example: "© Liteutils · bottom right · 40% opacity",
        howTo: [
          "Drop the image you want to stamp",
          "Type the text and tune its corner, size and opacity",
          "Stamp, then download the watermarked image",
        ],
        faq: [
          {
            q: "Can I watermark a whole folder?",
            a: "Use a Stack; each photo gets the same text and placement.",
          },
          {
            q: "Why did my text shrink?",
            a: "Long text is scaled down so it stays inside the image margins.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    text: options["text"] ?? DEFAULT_TEXT,
    opacity: clamp(numberOption(options["opacity"], DEFAULT_OPACITY), 5, 100),
    corner: cornerOption(options["corner"], DEFAULT_CORNER),
    size: clamp(numberOption(options["size"], DEFAULT_SIZE), 2, 15),
  }),
})
