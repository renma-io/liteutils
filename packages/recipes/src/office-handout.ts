import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "office-handout",
  name: "Office Handout",
  description:
    "Turn a Word document into a PDF, number every page and compress the finished handout for sharing.",
  category: "pdf",
  keywords: ["word handout", "docx to numbered pdf", "office pdf recipe", "document handout"],
  steps: [
    {
      tool: "docx-to-pdf",
      values: {
        pageSize: "a4",
        margin: 54,
        fontSize: 11,
        outputName: "handout.pdf",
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
    {
      tool: "pdf-compress",
      values: { level: "balanced", outputName: "handout.pdf" },
    },
  ],
  output: { naming: "{name}-handout.pdf" },
  copy: {
    howTo: [
      "Drop a modern Word .docx file",
      "The recipe lays the text out as a PDF, numbers every page and compresses the result",
      "Download the finished handout",
    ],
    faq: [
      {
        q: "Will the PDF match the Word layout?",
        a: "No. The first step is the local text layout: headings, paragraphs and lists keep their order, but images, columns, table borders, headers, footers and exact fonts are not reproduced. The recipe is for a readable handout, not a pixel-perfect Office export.",
      },
      {
        q: "Why number and compress after converting?",
        a: "The page-number step needs the final page count, which only exists after the Office file has become a PDF. Compression runs last so the numbers and their font are already part of the page content.",
      },
      {
        q: "Can I start from a PowerPoint deck?",
        a: "This recipe starts with the Word page. For slides, run PowerPoint to PDF first, then use Add Page Numbers and Compress PDF on the result; the same three ideas apply with one slide per page.",
      },
    ],
  },
})
