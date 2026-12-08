import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "pdf-print-pack",
  name: "PDF Print Pack",
  description:
    "Add a confidential header and page numbers to a PDF, then compress it into a tidy print copy.",
  category: "pdf",
  keywords: ["pdf print pack", "confidential pdf", "numbered pdf", "print-ready pdf"],
  steps: [
    {
      tool: "pdf-header-footer",
      values: {
        header: "Confidential · {date}",
        footer: "",
        fontSize: 9,
        margin: 24,
        color: "#211D17",
        outputName: "stamped.pdf",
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
        outputName: "numbered.pdf",
      },
    },
    { tool: "pdf-compress", values: { level: "balanced", outputName: "print.pdf" } },
  ],
  output: { naming: "{name}-print.pdf" },
  copy: {
    howTo: [
      "Drop a PDF",
      "The recipe adds a dated Confidential header, numbers every page, then compresses the result",
      "Download the print-ready copy",
    ],
    faq: [
      {
        q: "Can I change the header wording?",
        a: "Customize saves a copy, then edit the header, date format or page-number position on the step that owns it.",
      },
      {
        q: "Does the header repeat on every page?",
        a: "Yes. The stamp step draws the same header on each page, and the page-number step adds the footer counter.",
      },
      {
        q: "Why compress last?",
        a: "Compression runs on the finished document, so the header and numbers are already in the page content and the lighter file keeps them.",
      },
    ],
  },
})
