import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_PADDING = 24
const DEFAULT_BACKGROUND = "#F4F0E8"
const DEFAULT_CAPTION = "Made with Liteutils"
const DEFAULT_RADIUS = 12

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const hexOption = (value: string | undefined, fallback: string): string => {
  if (value === undefined) return fallback
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return fallback
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return `#${full.toUpperCase()}`
}

/**
 * Replaces the frozen Photo Frame page as a workspace. Padding, background,
 * caption, shadow and radius keep their ids and defaults; the live preview is
 * new, while Export writes the same PNG the frozen page did.
 */
export const meta = defineMeta({
  id: "screenshot-studio",
  kind: "workspace",
  icon: "camera",
  fields: {
    padding: F.number("Padding", DEFAULT_PADDING, { min: 0, max: 160, step: 1, unit: "px" }),
    background: F.color("Background", DEFAULT_BACKGROUND),
    caption: F.text("Caption", DEFAULT_CAPTION, { placeholder: "Optional caption" }),
    shadow: F.toggle("Drop shadow", true),
    radius: F.number("Corner radius", DEFAULT_RADIUS, {
      min: 0,
      max: 64,
      step: 1,
      unit: "px",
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
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "screenshot-studio",
      name: "Screenshot Studio",
      description: "Frame screenshots with paper, shadows, and captions.",
      category: "images",
      keywords: [
        "frame screenshot",
        "screenshot background",
        "add caption to screenshot",
        "screenshot studio",
        "photo frame",
      ],
      defaults: {
        padding: DEFAULT_PADDING,
        background: DEFAULT_BACKGROUND,
        caption: DEFAULT_CAPTION,
        shadow: true,
        radius: DEFAULT_RADIUS,
      },
      copy: {
        example: "app.png → framed.png with 24px padding",
        howTo: [
          "Drop a screenshot or photo",
          "Choose the padding, paper color, corner radius and caption",
          "Export, then download the framed PNG",
        ],
        faq: [
          {
            q: "Can I use my own background?",
            a: "Yes. Drop an image or pick a paper color.",
          },
          {
            q: "Which image types can I frame?",
            a: "PNG, JPEG, WebP, AVIF, GIF, and SVG screenshots all work; the export is always PNG.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    padding: Math.round(clamp(numberOption(options["padding"], DEFAULT_PADDING), 0, 160)),
    background: hexOption(options["background"], DEFAULT_BACKGROUND),
    caption: options["caption"] ?? DEFAULT_CAPTION,
    shadow: booleanOption(options["shadow"], true),
    radius: Math.round(clamp(numberOption(options["radius"], DEFAULT_RADIUS), 0, 64)),
  }),
})
