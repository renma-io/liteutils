import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "pdf-to-social-images",
  name: "PDF Pages to Shareable Images",
  description:
    "Render each PDF page as an image, resize it for social posts and convert it to JPEG.",
  category: "pdf",
  keywords: ["pdf to jpeg pages", "pdf to social images", "export pdf pages"],
  steps: [
    {
      tool: "pdf-to-images",
      values: { format: "png", dpi: 150, pages: "all", quality: 90, prefix: "page" },
    },
    {
      tool: "image-resize",
      values: { mode: "pixels", width: 1200, height: 1200, lockAspect: true },
    },
    { tool: "image-convert", values: { format: "jpeg", quality: 85 } },
  ],
  output: { naming: "{name}.jpg" },
  copy: {
    howTo: [
      "Drop a PDF",
      "The recipe renders every page, fits it to 1200 px and writes JPEGs",
      "Download the images, or keep them in a ZIP for several pages",
    ],
    faq: [
      {
        q: "Does it read the PDF text?",
        a: "No. This is an image export, so a scanned PDF works without OCR, but the result is not searchable text.",
      },
      {
        q: "How many pages can I convert?",
        a: "A page becomes an image one at a time, so long documents take longer. Use the pages field in a custom copy to export a range.",
      },
    ],
  },
})
