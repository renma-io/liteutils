import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLUMNS = 100

/**
 * The ASCII conversion is a pure luminance sample: each output character
 * averages a rectangular block of source pixels, so noise and JPEG grain do
 * not become random characters.
 */
export const meta = defineMeta({
  id: "image-ascii",
  kind: "job",
  icon: "text",
  fields: {
    columns: F.number("Columns", DEFAULT_COLUMNS, {
      min: 20,
      max: 300,
      step: 1,
      hint: "Characters per line; the row count follows the image shape.",
    }),
    charset: F.choice(
      "Character set",
      "standard",
      [
        ["standard", "Standard"],
        ["blocks", "Blocks"],
        ["detailed", "Detailed"],
      ],
      { control: "segmented", hint: "Darker pixels use denser characters." },
    ),
    invert: F.toggle("Invert", false, {
      hint: "Use light characters for dark areas; helpful on a dark terminal.",
    }),
    aspect: F.number("Character aspect", 0.5, {
      min: 0.3,
      max: 1,
      step: 0.05,
      hint: "0.5 compensates for tall terminal characters; 1 keeps square cells.",
    }),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Convert to ASCII",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "image-to-ascii",
      name: "Image to ASCII Art",
      description:
        "Turn a photo into monospaced ASCII art with a chosen width, character set and inversion.",
      category: "images",
      alsoIn: ["text"],
      keywords: [
        "image to ascii",
        "ascii art",
        "photo to text",
        "ascii generator",
        "monospace art",
      ],
      copy: {
        example: "a 640 × 420 photo at 100 columns → 33 lines of ASCII art",
        howTo: [
          "Drop the image you want to convert",
          "Set the width and pick a character set",
          "Copy the monospaced art into a README, chat or terminal",
        ],
        faq: [
          {
            q: "Why does the art look squashed?",
            a: "Terminal characters are taller than they are wide. The Character aspect setting defaults to 0.5 to compensate; raise it when your font is closer to square.",
          },
          {
            q: "Is colour preserved?",
            a: "No. The result is plain text based on luminance, so it survives a chat window, a README or a terminal without ANSI escapes.",
          },
        ],
      },
    },
  ],
})
