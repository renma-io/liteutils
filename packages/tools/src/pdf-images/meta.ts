import { F, defineMeta } from "@liteutils/toolkit"

/**
 * Extracts the raster images a PDF page actually paints. pdf.js decodes the
 * embedded streams, so the output is a regular PNG or JPEG the visitor can
 * inspect; it is not a page render and it does not reconstruct vector art.
 */
export const meta = defineMeta({
  id: "pdf-images",
  kind: "job",
  icon: "image",
  fields: {
    pages: F.text("Pages", "all", {
      hint: "Use all, 1-3, 5, or odd. Page numbers count from 1.",
    }),
    minSize: F.number("Minimum side", 32, {
      min: 0,
      max: 4096,
      step: 1,
      unit: "px",
      hint: "Skip icons and tiny masks smaller than this; 0 keeps everything.",
    }),
    format: F.choice(
      "Format",
      "png",
      [
        ["png", "PNG"],
        ["jpeg", "JPEG"],
      ],
      { control: "segmented" },
    ),
    quality: F.number("JPEG quality", 90, {
      min: 10,
      max: 100,
      step: 1,
      unit: "%",
      visibleWhen: { field: "format", is: ["jpeg"] },
      hint: "PNG ignores this setting.",
    }),
    prefix: F.text("File prefix", "image", {
      hint: "Files are named report-image-p1-1.png and so on.",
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
  primaryAction: "Extract images",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "pdf-images",
      name: "Extract PDF Images",
      description:
        "Pull the embedded raster images out of a PDF and save each one as a PNG or JPEG.",
      category: "images",
      keywords: [
        "extract pdf images",
        "pdf to images",
        "pdf pictures",
        "save images from pdf",
        "pdf image extractor",
      ],
      copy: {
        example: "a product sheet with four photos → four PNG files, one per embedded image",
        howTo: [
          "Drop a PDF",
          "Choose the pages, minimum size and output format",
          "Extract, then download the images or save them to the Desk",
        ],
        faq: [
          {
            q: "Does this render whole pages?",
            a: "No. It extracts the embedded raster images a page paints. Use PDF to Images when you need the full page, including text and vector shapes.",
          },
          {
            q: "Why are some pictures missing?",
            a: "Vector drawings, gradients and live form fields are not raster images, and very small icons are skipped by the minimum-side setting. Scanned pages usually contain one large image and extract cleanly.",
          },
          {
            q: "What happens to a repeated logo?",
            a: "The same embedded image is written once per page. A logo reused on every page appears once on each of those pages, not once for the whole document.",
          },
        ],
      },
    },
  ],
})
