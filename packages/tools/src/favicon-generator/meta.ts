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

const sourceOption = (
  value: string | undefined,
  fallback: "auto" | "image" | "letter",
): "auto" | "image" | "letter" =>
  value === "auto" || value === "image" || value === "letter" ? value : fallback

const outputOption = (
  value: string | undefined,
  fallback: "all" | "app" | "ico",
): "all" | "app" | "ico" =>
  value === "all" || value === "app" || value === "ico" ? value : fallback

/**
 * Replaces the frozen Tiny Icon page. The letter, background and shape ids and
 * defaults are the old form's; the image is optional so a letter icon can be
 * generated with no file staged. `output` picks the favicon set, app sizes or
 * one ICO file.
 */
export const meta = defineMeta({
  id: "favicon-generator",
  kind: "job",
  icon: "square",
  fields: {
    source: F.choice(
      "Source",
      "auto",
      [
        ["auto", "Image or letter"],
        ["image", "Image only"],
        ["letter", "Letter only"],
      ],
      { control: "segmented" },
    ),
    output: F.choice(
      "Output",
      "all",
      [
        ["all", "Favicon set"],
        ["app", "App icons"],
        ["ico", "ICO only"],
      ],
      { control: "segmented" },
    ),
    letter: F.text("Letter fallback", DEFAULT_LETTER, {
      visibleWhen: { field: "source", is: ["auto", "letter"] },
      hint: "Used when no image is staged.",
    }),
    background: F.color("Letter background", DEFAULT_BACKGROUND, {
      visibleWhen: { field: "source", is: ["auto", "letter"] },
    }),
    shape: F.choice(
      "Letter shape",
      DEFAULT_SHAPE,
      [
        ["rounded", "Rounded"],
        ["square", "Square"],
        ["circle", "Circle"],
      ],
      { control: "segmented", visibleWhen: { field: "source", is: ["auto", "letter"] } },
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
      defaults: { source: "auto", output: "all" },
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
    {
      slug: "app-icon-generator",
      name: "App Icon Generator",
      description:
        "Create 180, 192, 512 and 1024 px app icons from a logo and download them in one ZIP.",
      category: "images",
      alsoIn: ["developer"],
      keywords: [
        "app icon generator",
        "android icon",
        "ios app icon",
        "launcher icon",
        "1024 icon",
      ],
      defaults: { source: "auto", output: "app" },
      locked: { output: "app" },
      copy: {
        example: "logo.png → apple-touch-icon-180.png, icon-192, icon-512, icon-1024",
        howTo: [
          "Drop a square logo, or type a fallback letter",
          "Generate the app icon sizes",
          "Download the ZIP and copy the icons into your app project",
        ],
        faq: [
          {
            q: "Which sizes are included?",
            a: "A 180 px Apple touch icon plus 192, 512 and 1024 px PNGs. The 192 and 512 files are the sizes a web manifest expects.",
          },
          {
            q: "Should the source be square?",
            a: "Yes. A square source fills the icon cleanly; a wide or tall image is fitted inside the square with empty space around it.",
          },
        ],
      },
    },
    {
      slug: "image-to-ico",
      name: "Image to ICO",
      description: "Turn a PNG, JPEG or SVG into a multi-size favicon.ico file ready to upload.",
      category: "images",
      alsoIn: [],
      keywords: ["image to ico", "png to ico", "make favicon.ico", "svg to ico"],
      defaults: { source: "image", output: "ico" },
      locked: { source: "image", output: "ico" },
      copy: {
        example: "logo.png → favicon.ico containing 16, 32 and 48 px images",
        howTo: [
          "Drop a square PNG, JPEG or SVG",
          "Generate the ICO",
          "Download favicon.ico and place it at the site root",
        ],
        faq: [
          {
            q: "What is inside the ICO?",
            a: "Three PNG-compressed images at 16, 32 and 48 px. Browsers pick the size they need from the one file.",
          },
          {
            q: "Can I use an SVG?",
            a: "Yes. The SVG is rendered to each icon size in the browser, then packed into the ICO. Keep the drawing inside a square viewBox for the cleanest result.",
          },
        ],
      },
    },
    {
      slug: "text-favicon",
      name: "Letter / Emoji Favicon",
      description:
        "Draw a letter or emoji favicon on a coloured shape and download the complete set.",
      category: "images",
      alsoIn: ["design"],
      keywords: ["letter favicon", "emoji favicon", "text icon", "initial favicon"],
      defaults: { source: "letter", output: "all", letter: "L" },
      locked: { source: "letter", output: "all" },
      copy: {
        example: "“L” on orange, rounded → letter-L-icons.zip",
        howTo: [
          "Type a letter or emoji",
          "Choose a background colour and shape",
          "Generate the set, then download the ZIP",
        ],
        faq: [
          {
            q: "Can I use an emoji?",
            a: "Yes. The first character in the letter field is drawn, and an emoji is one character. Use a colour that contrasts with the emoji.",
          },
          {
            q: "Why is the file named letter-L-icons.zip?",
            a: "The archive name uses the first character so several letter icons can sit in one download folder without colliding.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    source: sourceOption(options["source"], "auto"),
    output: outputOption(options["output"], "all"),
    letter: options["letter"] ?? DEFAULT_LETTER,
    background: hexOption(options["background"], DEFAULT_BACKGROUND),
    shape: shapeOption(options["shape"], DEFAULT_SHAPE),
  }),
})
