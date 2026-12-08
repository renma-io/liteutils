import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "pdf-image-contact-sheet",
  name: "PDF Image Contact Sheet",
  description:
    "Pull every embedded image out of a PDF and lay them into one labelled contact sheet.",
  category: "images",
  keywords: [
    "pdf contact sheet",
    "pdf image grid",
    "extract pdf photos",
    "pdf image overview",
    "pdf thumbnail sheet",
  ],
  steps: [
    {
      tool: "pdf-images",
      values: {
        pages: "all",
        minSize: 32,
        format: "png",
        quality: 90,
        prefix: "pdf",
      },
    },
    {
      tool: "contact-sheet",
      mode: "all",
      values: {
        columns: 4,
        cellSize: 240,
        gap: 12,
        padding: 24,
        labels: true,
        title: "PDF image sheet",
        background: "#F4F0E8",
        outputName: "pdf-contact-sheet.png",
      },
    },
  ],
  output: { naming: "{name}-contact-sheet.png" },
  copy: {
    howTo: [
      "Drop a PDF that contains photos, scans or diagrams",
      "Every embedded image is extracted, then the second step lays them into a labelled grid",
      "Download the finished contact sheet",
    ],
    faq: [
      {
        q: "What if the PDF has no embedded images?",
        a: "A text-only or vector-only PDF has nothing to extract, so the first step reports that and the sheet step receives no images. Render the pages with PDF to Images first when the page itself is the picture.",
      },
      {
        q: "Are the images in reading order?",
        a: "They follow the page order and the order the page paints them, which is usually but not always the visual reading order. The file labels on the sheet make the result easy to check.",
      },
      {
        q: "Does it preserve the original image quality?",
        a: "The extractor decodes each embedded stream and writes a fresh PNG, and the contact sheet crops each one to a square cell at the chosen cell size. Use Extract PDF Images alone when you need the full images.",
      },
    ],
  },
})
