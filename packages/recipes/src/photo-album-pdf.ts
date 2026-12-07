import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "photo-album-pdf",
  name: "Photo Album PDF",
  description: "Turn a set of images into one PDF and add page numbers for a printable album.",
  category: "pdf",
  keywords: ["images to pdf album", "photo book pdf", "add page numbers pdf"],
  steps: [
    {
      tool: "images-to-pdf",
      values: {
        pageSize: "a4",
        orientation: "auto",
        fit: "contain",
        margin: 24,
        background: "#FFFFFF",
        outputName: "album.pdf",
      },
    },
    {
      tool: "pdf-page-numbers",
      values: {
        format: "Page {page} of {pages}",
        position: "bottom-center",
        startPage: 1,
        startNumber: 1,
        fontSize: 10,
        margin: 24,
        color: "#211D17",
        outputName: "album-numbered.pdf",
      },
    },
  ],
  output: { naming: "{name}.pdf" },
  copy: {
    howTo: [
      "Drop the photos for the album",
      "The chain lays them on A4 pages and numbers every page",
      "Download the finished PDF",
    ],
    faq: [
      {
        q: "Can I control the order?",
        a: "Yes. Images are added in the order they appear in the file picker or folder; rename them before dropping if the order matters.",
      },
      {
        q: "Which page size does it use?",
        a: "A4 with a 24 pt margin, fitting each photo without cropping. Customize the recipe to switch to Letter or a bleed layout.",
      },
    ],
  },
})
