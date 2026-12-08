import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "pdf-email-extractor",
  name: "PDF Email Extractor",
  description: "Read the text layer of a PDF and collect every email address into one clean list.",
  category: "pdf",
  keywords: [
    "extract emails from pdf",
    "pdf email list",
    "pdf contact list",
    "pdf email extractor",
  ],
  steps: [
    {
      tool: "pdf-to-text",
      values: {
        pages: "all",
        separator: "blank",
        trim: true,
        outputName: "contact.txt",
      },
    },
    {
      tool: "extract-emails",
      values: {
        unique: true,
        sort: false,
        includeMarker: true,
      },
    },
  ],
  output: { naming: "{name}-emails.txt" },
  copy: {
    howTo: [
      "Drop a PDF that contains email addresses in its text layer",
      "The first step extracts the text page by page, then the second collects the addresses",
      "Review the one-per-line list and download it as a text file",
    ],
    faq: [
      {
        q: "Why did a scanned PDF produce nothing?",
        a: "A scan is an image without a text layer. This recipe does not run OCR, so the extractor has no words to search. OCR the PDF first, then run the recipe on the searchable copy.",
      },
      {
        q: "Are repeated addresses removed?",
        a: "Yes. The email step keeps the first occurrence of each exact address, so a name repeated in a header and a footer appears once. Addresses that differ only in case are kept separately.",
      },
      {
        q: "Is the PDF uploaded to find the addresses?",
        a: "No. The text layer is read in this tab, the addresses are collected locally, and only the finished list is offered for download.",
      },
    ],
  },
})
