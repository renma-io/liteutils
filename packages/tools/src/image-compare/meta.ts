import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_GAP = 16
const MODES = ["side-by-side", "difference"] as const
type CompareMode = (typeof MODES)[number]

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const modeOption = (value: string | undefined, fallback: CompareMode): CompareMode => {
  if (value === undefined) return fallback
  return value === "difference" ? "difference" : fallback
}

/**
 * Replaces the frozen Snapshot Compare page. The view and gap ids/defaults are
 * the old form's; a second image is optional exactly as before.
 */
export const meta = defineMeta({
  id: "image-compare",
  kind: "job",
  icon: "diff",
  fields: {
    mode: F.choice(
      "View",
      "side-by-side",
      [
        ["side-by-side", "Side by side"],
        ["difference", "Difference"],
      ],
      { control: "segmented" },
    ),
    gap: F.number("Gap", DEFAULT_GAP, { min: 0, max: 64, step: 1, unit: "px" }),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: true,
    min: 1,
    max: 2,
  },
  sample: "image",
  primaryAction: "Compare",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "image-compare",
      name: "Image Compare",
      description: "Compare two images side by side or as an amplified difference image.",
      category: "images",
      keywords: ["compare images", "image diff", "before after images", "find image changes"],
      copy: {
        example: "before.png + after.png → side-by-side.png",
        howTo: [
          "Drop two images",
          "Pick side by side or difference view",
          "Compare, then download the comparison image",
        ],
        faq: [
          {
            q: "Do the images need the same size?",
            a: "No. The second image is scaled to the first one before pixels are compared.",
          },
          {
            q: "How is the difference measured?",
            a: "Each channel's absolute difference is averaged, and strongly changed pixels are counted.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: modeOption(options["mode"], "side-by-side"),
    gap: clamp(numberOption(options["gap"], DEFAULT_GAP), 0, 64),
  }),
})
