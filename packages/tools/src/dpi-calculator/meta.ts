import { F, defineMeta } from "@liteutils/toolkit"

const UNIT_OPTIONS = [
  ["in", "Inches"],
  ["cm", "Centimetres"],
  ["mm", "Millimetres"],
] as const

const firstNumber = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const isUnit = (value: string | undefined): value is "in" | "cm" | "mm" =>
  value === "in" || value === "cm" || value === "mm"

const isMode = (value: string | undefined): value is "dpi" | "resolution" =>
  value === "dpi" || value === "resolution"

/**
 * One implementation answers the two inventory questions from opposite ends:
 * print size plus DPI gives pixels, and pixels plus print size gives DPI. The
 * locked mode hides the fields the other direction would not read.
 */
export const meta = defineMeta({
  id: "dpi-calculator",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "text",
  fields: {
    mode: F.choice(
      "Direction",
      "dpi",
      [
        ["dpi", "Print size to pixels"],
        ["resolution", "Pixels to DPI"],
      ],
      { control: "segmented" },
    ),
    printWidth: F.number("Print width", 8, {
      min: 0.01,
      max: 10_000,
      step: 0.01,
      hint: "The physical width of the finished print.",
    }),
    printHeight: F.number("Print height", 10, {
      min: 0.01,
      max: 10_000,
      step: 0.01,
      hint: "The physical height of the finished print.",
    }),
    unit: F.choice("Print unit", "in", UNIT_OPTIONS, { control: "segmented" }),
    dpi: F.number("Resolution", 300, {
      min: 1,
      max: 9600,
      step: 1,
      unit: "DPI",
      visibleWhen: { field: "mode", is: ["dpi"] },
      hint: "300 DPI is the usual print target; 150 DPI is a rougher draft.",
    }),
    pixelWidth: F.number("Pixel width", 3000, {
      min: 1,
      max: 100_000,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["resolution"] },
    }),
    pixelHeight: F.number("Pixel height", 2400, {
      min: 1,
      max: 100_000,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["resolution"] },
    }),
  },
  presets: [
    {
      slug: "dpi-calculator",
      name: "DPI & Print Size",
      description:
        "Work out the pixel dimensions a print needs from its physical size and target DPI, plus the file footprint.",
      category: "design",
      keywords: [
        "dpi calculator",
        "print size calculator",
        "pixels per inch",
        "print resolution",
        "how many pixels to print",
      ],
      locked: { mode: "dpi" },
      defaults: { printWidth: 8, printHeight: 10, unit: "in", dpi: 300 },
      copy: {
        example: "8 × 10 in at 300 DPI → 2400 × 3000 px, about 7.2 megapixels",
        howTo: [
          "Enter the physical width and height of the print",
          "Choose inches, centimetres or millimetres, then set the target DPI",
          "Read the pixel dimensions and the uncompressed file size",
        ],
        faq: [
          {
            q: "Is 300 DPI always necessary?",
            a: "It is the common target for a print viewed closely, such as a photo book. Large posters are often printed at 150 DPI or less because the viewing distance is greater. Ask the printer which figure it expects.",
          },
          {
            q: "Does a larger DPI always mean a better print?",
            a: "No. Upscaling a small original adds pixels without adding detail. If the source is smaller than the calculated size, choose a lower DPI or a smaller print rather than inventing sharpness.",
          },
          {
            q: "Why does the file size only say uncompressed?",
            a: "The estimate is the raw pixel payload at three bytes per pixel. JPEG, PNG and WebP compress it to very different sizes depending on the image content, so a real file is almost always smaller.",
          },
        ],
      },
    },
    {
      slug: "resolution-calculator",
      name: "Resolution Calculator",
      description:
        "Find the effective DPI of an image from its pixel dimensions and the size it will be printed at.",
      category: "utilities",
      keywords: [
        "resolution calculator",
        "dpi from pixels",
        "print resolution check",
        "pixels per inch calculator",
        "image print size",
      ],
      locked: { mode: "resolution" },
      defaults: {
        pixelWidth: 3000,
        pixelHeight: 2400,
        printWidth: 10,
        printHeight: 8,
        unit: "in",
      },
      copy: {
        example: "3000 × 2400 px printed at 10 × 8 in → 300 DPI",
        howTo: [
          "Enter the image's pixel width and height",
          "Enter the print size and its unit",
          "Compare the horizontal and vertical DPI before sending it to print",
        ],
        faq: [
          {
            q: "Why are there two DPI values?",
            a: "DPI is pixels divided by printed length on each axis. If the image and paper have different aspect ratios, the two answers differ and part of the image may be cropped or stretched. Match the ratio, or use the lower value as the conservative figure.",
          },
          {
            q: "What counts as a good print resolution?",
            a: "Around 300 DPI suits a photo held in the hand, 200 DPI is usually fine for a poster seen from a step away, and 150 DPI works for a large banner. Below about 120 DPI, individual pixels can become visible on close inspection.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: isMode(options["mode"]) ? options["mode"] : "dpi",
    printWidth: firstNumber(options["width"], 8),
    printHeight: firstNumber(options["height"], 10),
    unit: isUnit(options["unit"]) ? options["unit"] : "in",
    dpi: firstNumber(options["dpi"], 300),
    pixelWidth: firstNumber(options["pixelsWide"], 3000),
    pixelHeight: firstNumber(options["pixelsHigh"], 2400),
  }),
})
