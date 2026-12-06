import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_LETTER = "L"
const DEFAULT_BACKGROUND = "#E4572E"
const DEFAULT_SHAPE = "rounded"
const SHAPES = ["rounded", "square", "circle"] as const
type IconShape = (typeof SHAPES)[number]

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

const shapeOption = (value: string | undefined, fallback: IconShape): IconShape => {
  if (value === undefined) return fallback
  return SHAPES.includes(value as IconShape) ? (value as IconShape) : fallback
}

/**
 * Replaces the frozen Tiny Icon page. The letter, background and shape ids
 * and defaults are the old form's; the image is optional so a letter icon can
 * be generated with no file staged.
 */
export const meta = defineMeta({
  id: "favicon-generator",
  kind: "job",
  icon: "square",
  fields: {
    letter: F.text("Letter fallback", DEFAULT_LETTER, {
      hint: "Used when no image is staged.",
    }),
    background: F.color("Letter background", DEFAULT_BACKGROUND),
    shape: F.choice(
      "Letter shape",
      DEFAULT_SHAPE,
      [
        ["rounded", "Rounded"],
        ["square", "Square"],
        ["circle", "Circle"],
      ],
      { control: "segmented" },
    ),
  },
  accepts: {
    tokens: ["image", "svg"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg"],
    multiple: false,
    min: 0,
  },
  sample: "image",
  primaryAction: "Generate icons",
  produces: { type: "files", tokens: ["zip"], arity: "one" },
  presets: [
    {
      slug: "favicon-generator",
      name: "Favicon Generator",
      description: "Generate favicon PNGs, an ICO and a web manifest from a logo or a letter.",
      category: "images",
      alsoIn: ["design", "developer"],
      keywords: ["favicon generator", "site icon", "app icons", "ico maker"],
      copy: {
        example: "logo.svg → favicon.ico + 192px + 512px",
        howTo: [
          "Drop a square logo, or type a fallback letter",
          "Pick the letter background and shape",
          "Generate the icons, then download the ZIP",
        ],
        faq: [
          {
            q: "Which files are in the ZIP?",
            a: "favicon-16/32/48.png, icon-192.png, icon-512.png, favicon.ico and site.webmanifest.",
          },
          {
            q: "What if I have no logo?",
            a: "Leave the file slot empty and the tool draws your letter on the chosen background.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    letter: options["letter"] ?? DEFAULT_LETTER,
    background: hexOption(options["background"], DEFAULT_BACKGROUND),
    shape: shapeOption(options["shape"], DEFAULT_SHAPE),
  }),
})
