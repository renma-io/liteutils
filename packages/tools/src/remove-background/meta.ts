import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TOLERANCE = 24

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Background Lift page. The `tolerance` id, default 24 and
 * 0–100 range are the old form's.
 */
export const meta = defineMeta({
  id: "remove-background",
  kind: "job",
  icon: "eye-off",
  fields: {
    tolerance: F.number("Tolerance", DEFAULT_TOLERANCE, {
      min: 0,
      max: 100,
      step: 1,
      unit: "%",
      control: "slider",
      hint: "Raise it for gradients and shadows; lower it to keep fine edges.",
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
  primaryAction: "Lift background",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "remove-background",
      name: "Remove Solid Background",
      description: "Make a plain, high-contrast background transparent and download a PNG.",
      category: "images",
      keywords: ["remove background", "transparent png", "background remover", "cut out product"],
      copy: {
        example: "product-on-white.jpg → product.png",
        howTo: [
          "Drop an image with a plain background",
          "Raise the tolerance if specks remain",
          "Lift the background, then download the transparent PNG",
        ],
        faq: [
          {
            q: "Does it work on busy backgrounds?",
            a: "It is tuned for plain backgrounds; a noisy scene usually keeps too many unmatched pixels.",
          },
          {
            q: "Why did nothing change?",
            a: "No corner pixels matched. Raise the tolerance or choose an image with a clearer background.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    tolerance: Math.round(clamp(numberOption(options["tolerance"], DEFAULT_TOLERANCE), 0, 100)),
  }),
})
