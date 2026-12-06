import { F, defineMeta } from "@liteutils/toolkit"

/**
 * The PDF companion to Word Counter. It has its own URL with no legacy slug:
 * `/word-count` stays the text counter so saved text recipes keep working,
 * while this page reads a PDF text layer and reports page-level counts.
 */
export const meta = defineMeta({
  id: "pdf-word-counter",
  kind: "job",
  icon: "type",
  fields: {
    wpm: F.number("Reading speed", 200, {
      min: 50,
      max: 1000,
      step: 10,
      unit: "wpm",
      hint: "Used for the reading-time estimate. 200 wpm is a comfortable adult pace.",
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
  primaryAction: "Count words",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "pdf-word-counter",
      name: "PDF Word Counter",
      description: "Count words, characters, sentences and paragraphs in a PDF, with per-page detail.",
      category: "pdf",
      alsoIn: ["text", "data"],
      keywords: [
        "pdf word count",
        "pdf word counter",
        "count words in pdf",
        "pdf character count",
        "pdf reading time",
      ],
      copy: {
        example: "report.pdf → 3,456 words across 12 pages",
        howTo: [
          "Drop one PDF with a text layer",
          "Adjust the reading speed if 200 words per minute is not right",
          "Read the totals and the per-page breakdown",
        ],
        faq: [
          {
            q: "Why does a scanned PDF show zero words?",
            a: "Scans are images without a text layer. This page does not run OCR, so there is nothing to count until the PDF is OCR'd.",
          },
          {
            q: "Does the count include headers and footers?",
            a: "Yes. Everything in the PDF text layer is counted, including repeated headers and page numbers.",
          },
        ],
      },
    },
  ],
})
