import { F, defineMeta } from "@liteutils/toolkit"

/**
 * A local font preview. The visitor's browser loads the font with FontFace,
 * draws the sample on a canvas and reads the OpenType name/metric tables; the
 * file is never uploaded.
 */
export const meta = defineMeta({
  id: "font-inspector",
  kind: "job",
  icon: "type",
  fields: {
    text: F.text("Sample text", "The quick brown fox jumps over the lazy dog\n0123456789", {
      multiline: true,
      maxLength: 400,
      hint: "Long lines wrap inside the sheet width.",
    }),
    size: F.number("Sample size", 48, {
      min: 12,
      max: 160,
      step: 1,
      unit: "px",
      hint: "The size of the main specimen lines.",
    }),
    width: F.number("Sheet width", 1000, {
      min: 300,
      max: 3000,
      step: 10,
      unit: "px",
    }),
    background: F.color("Background", "#F4F0E8"),
    foreground: F.color("Text colour", "#211D17"),
    outputName: F.text("Output name", "font-preview.png"),
  },
  accepts: {
    tokens: ["font"],
    mimes: [
      "font/*",
      "application/font-woff",
      "application/x-font-ttf",
      "application/x-font-opentype",
    ],
    extensions: [".ttf", ".otf", ".woff", ".woff2"],
    multiple: false,
    min: 1,
    max: 1,
  },
  primaryAction: "Preview font",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "font-inspector",
      name: "Font Preview",
      description:
        "Preview a local font file at any size and read its family, weight, glyph count and metrics.",
      category: "design",
      keywords: [
        "font preview",
        "font inspector",
        "view font file",
        "ttf preview",
        "opentype metadata",
      ],
      copy: {
        example: "Inter-Regular.woff2 at 48 px → a specimen PNG naming Inter and its metrics",
        howTo: [
          "Drop a TTF, OTF, WOFF or WOFF2 file",
          "Choose the sample size and sheet width",
          "Preview, then download the specimen PNG",
        ],
        faq: [
          {
            q: "Which font formats work?",
            a: "Any format the browser's FontFace API accepts: TTF, OTF, WOFF and WOFF2. WOFF2 uses compressed tables, so the preview still renders but the name and metrics may show as unavailable.",
          },
          {
            q: "Does it install the font?",
            a: "No. FontFace loads it for this tab only, and the file stays on your device. Nothing is added to the system font list or sent to a server.",
          },
          {
            q: "Why can the family name be missing?",
            a: "Some subsets omit the name table, and WOFF2 hides it behind compression. The specimen is still drawn from the actual outlines; only the metadata labels are unavailable.",
          },
        ],
      },
    },
  ],
})
