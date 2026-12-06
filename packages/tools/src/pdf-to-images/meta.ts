import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseFloat(value ?? "")
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Paper to Photo page. Format, DPI, page list, JPEG
 * quality and prefix keep their old ids, defaults and ranges.
 */
export const meta = defineMeta({
  id: "pdf-to-images",
  kind: "job",
  icon: "image",
  fields: {
    format: F.choice(
      "Format",
      "png",
      [
        ["png", "PNG"],
        ["jpeg", "JPEG"],
      ],
      { control: "segmented" },
    ),
    dpi: F.number("Resolution", 150, {
      min: 36,
      max: 600,
      step: 1,
      unit: "DPI",
      hint: "150 for screens, 300 for print.",
    }),
    pages: F.text("Pages", "all", { hint: "Use all, 1-3, 5, or odd." }),
    quality: F.number("JPEG quality", 90, {
      min: 10,
      max: 100,
      step: 1,
      unit: "%",
      hint: "PNG ignores this setting.",
    }),
    prefix: F.text("File prefix", "page", {
      hint: "Files are named report-page-01.png and so on.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "pdf",
  primaryAction: "Render",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "pdf-to-images",
      name: "PDF to Images",
      description: "Render PDF pages to PNG or JPEG at any DPI, with a page range and file prefix.",
      category: "pdf",
      alsoIn: ["images", "files"],
      keywords: ["pdf to png", "pdf to jpeg", "pdf to images", "render pdf", "pdf pages"],
      copy: {
        example: "deck.pdf → deck-page-01.png … deck-page-12.png",
        howTo: [
          "Drop one PDF",
          "Choose PNG or JPEG, a DPI and the pages",
          "Render, then download each page image",
        ],
        faq: [
          {
            q: "What DPI should I use?",
            a: "150 for screens, 300 for print. Higher values take longer and produce larger files.",
          },
          {
            q: "Why did a page fail to render?",
            a: "A very large page at a high DPI can exceed the canvas limit. Lower the DPI or render fewer pages.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format: options["format"] === "jpeg" ? "jpeg" : "png",
    dpi: Math.min(600, Math.max(36, numberOption(options["dpi"], 150))),
    pages: options["pages"] ?? "all",
    quality: Math.min(100, Math.max(10, numberOption(options["quality"], 90))),
    prefix: options["prefix"] ?? "page",
  }),
})
