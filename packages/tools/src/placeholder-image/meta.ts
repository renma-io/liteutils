import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_WIDTH = 1200
const DEFAULT_HEIGHT = 630

/**
 * A no-input generator: the field values are the whole input, so the page can
 * run before a file is staged. PNG is drawn on the main-thread canvas; SVG is
 * assembled as text, which keeps both paths local and dependency-free.
 */
export const meta = defineMeta({
  id: "placeholder-image",
  kind: "job",
  icon: "image",
  fields: {
    width: F.number("Width", DEFAULT_WIDTH, { min: 16, max: 6000, step: 1, unit: "px" }),
    height: F.number("Height", DEFAULT_HEIGHT, { min: 16, max: 6000, step: 1, unit: "px" }),
    label: F.text("Label", "Placeholder", {
      maxLength: 80,
      hint: "The large centred line. Leave it blank to show only the size.",
    }),
    showSize: F.toggle("Show dimensions", true, {
      hint: "Print 1200 × 630 below the label.",
    }),
    guides: F.toggle("Third-line guides", true, {
      hint: "Faint lines at the 1/3 and 2/3 marks help with safe areas.",
    }),
    background: F.color("Background", "#E8E0D0"),
    foreground: F.color("Text colour", "#211D17"),
    format: F.choice(
      "Format",
      "png",
      [
        ["png", "PNG"],
        ["svg", "SVG"],
      ],
      { control: "segmented" },
    ),
    outputName: F.text("Output name", "placeholder.png", {
      hint: "The chosen format's extension is applied if the name has none.",
    }),
  },
  accepts: {
    tokens: [],
    mimes: [],
    extensions: [],
    multiple: false,
    min: 0,
    max: 0,
  },
  primaryAction: "Generate image",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "placeholder-image",
      name: "Placeholder Image Generator",
      description:
        "Generate a local placeholder image at any size, with your own label, colours and guides.",
      category: "images",
      alsoIn: ["developer", "design"],
      keywords: [
        "placeholder image",
        "placeholder generator",
        "dummy image",
        "image mockup",
        "layout placeholder",
      ],
      copy: {
        example: "1200 × 630 with the label “Hero image” → a PNG for a layout mock",
        howTo: [
          "Set the dimensions and the label",
          "Pick the colours, guides and PNG or SVG output",
          "Generate, then download the file",
        ],
        faq: [
          {
            q: "Can I use it as a real image?",
            a: "Yes. It is a normal PNG or SVG made in this tab, with no watermark, network request or attribution requirement. Draw over it in your design tool when the real image arrives.",
          },
          {
            q: "Why generate SVG instead of PNG?",
            a: "An SVG stays sharp at every size and is a few hundred bytes. Use PNG when a tool or a CMS only accepts a raster image.",
          },
        ],
      },
    },
  ],
})
