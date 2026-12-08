import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseFloat(value ?? "")
  return Number.isFinite(parsed) ? parsed : fallback
}

const formatOption = (
  value: string | undefined,
  fallback: "png" | "jpeg" | "webp",
): "png" | "jpeg" | "webp" => {
  if (value === "png" || value === "jpeg" || value === "webp") return value
  return fallback
}

/**
 * Replaces the frozen Paper to Photo page. Format, DPI, page list, JPEG
 * quality and prefix keep their old ids, defaults and ranges. The format field
 * now also accepts WebP, and the JPG/PNG/WebP presets lock one encoder.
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
        ["webp", "WebP"],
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
      hint: "PNG ignores this setting; JPEG and WebP use it.",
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
      category: "images",
      alsoIn: [],
      keywords: ["pdf to png", "pdf to jpeg", "pdf to images", "render pdf", "pdf pages"],
      defaults: { format: "png" },
      copy: {
        example: "deck.pdf → deck-page-01.png … deck-page-12.png",
        howTo: [
          "Drop one PDF",
          "Choose PNG, JPEG or WebP, a DPI and the pages",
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
    {
      slug: "pdf-to-jpg",
      name: "PDF to JPG",
      description:
        "Render each PDF page as a JPEG at your chosen DPI, with a page list and a file prefix.",
      category: "pdf",
      alsoIn: [],
      keywords: ["pdf to jpg", "pdf to jpeg", "pdf page to photo", "convert pdf to image"],
      defaults: { format: "jpeg", quality: 90 },
      locked: { format: "jpeg" },
      copy: {
        example: "report.pdf, 150 DPI → report-page-01.jpg …",
        howTo: [
          "Drop one PDF",
          "Set the DPI and the pages to render",
          "Render, then download the JPG files",
        ],
        faq: [
          {
            q: "What quality is used?",
            a: "The default is 90%. Lower it to shrink the files, or raise it for screenshots and fine text. The quality field disappears when the preset locks the encoder.",
          },
          {
            q: "Can I render one page only?",
            a: "Yes. Put that page number in Pages, such as 4, and only page 4 is rendered.",
          },
        ],
      },
    },
    {
      slug: "pdf-to-png",
      name: "PDF to PNG",
      description:
        "Render PDF pages as lossless PNG images with transparency-free white backgrounds.",
      category: "pdf",
      alsoIn: [],
      keywords: ["pdf to png", "pdf to image", "lossless pdf render", "pdf page png"],
      defaults: { format: "png", quality: 90 },
      locked: { format: "png" },
      copy: {
        example: "deck.pdf at 300 DPI → deck-page-01.png …",
        howTo: [
          "Drop one PDF",
          "Choose a DPI and the pages",
          "Render, then download the PNG files",
        ],
        faq: [
          {
            q: "Why use PNG instead of JPEG?",
            a: "PNG is lossless, so text edges and flat graphics stay crisp. The files are larger than JPEG, especially at 300 DPI.",
          },
          {
            q: "Does the quality field matter?",
            a: "No. PNG ignores it, and this preset locks the format to PNG so the encoder is predictable.",
          },
        ],
      },
    },
    {
      slug: "pdf-to-webp",
      name: "PDF to WebP",
      description:
        "Render PDF pages as compact WebP images for the web, at a DPI and quality you choose.",
      category: "pdf",
      alsoIn: [],
      keywords: ["pdf to webp", "webp pdf pages", "pdf image webp", "render pdf webp"],
      defaults: { format: "webp", quality: 85 },
      locked: { format: "webp" },
      copy: {
        example: "brochure.pdf at 150 DPI → brochure-page-01.webp …",
        howTo: [
          "Drop one PDF",
          "Set the DPI, page list and WebP quality",
          "Render, then download the WebP files",
        ],
        faq: [
          {
            q: "Why did rendering fail with a WebP error?",
            a: "The browser could not encode WebP for this canvas. Choose the PDF to PNG page instead; the same pages render losslessly.",
          },
          {
            q: "Are the pages smaller than JPEG?",
            a: "Often, at a similar visual quality. The result table or file sizes show the real difference for your document.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    format: formatOption(options["format"], "png"),
    dpi: Math.min(600, Math.max(36, numberOption(options["dpi"], 150))),
    pages: options["pages"] ?? "all",
    quality: Math.min(100, Math.max(10, numberOption(options["quality"], 90))),
    prefix: options["prefix"] ?? "page",
  }),
})
