import { defineMeta } from "@liteutils/toolkit"

/**
 * A separate implementation from the `pdf-structure` inspectors because its
 * output port is files, not text. A PDF can legally carry any number of
 * embedded files; one attachment is returned directly and two or more travel
 * in a ZIP so the job always produces exactly one artifact.
 */
export const meta = defineMeta({
  id: "pdf-attachments",
  kind: "job",
  icon: "archive",
  fields: {},
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "pdf",
  primaryAction: "Extract",
  produces: { type: "files", tokens: ["any", "zip"], arity: "one" },
  presets: [
    {
      slug: "pdf-attachments",
      name: "PDF Attachment Extractor",
      description:
        "Extract files embedded in a PDF, keep safe original names and MIME types, and collect several files in one ZIP.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf attachments",
        "extract pdf attachments",
        "embedded files",
        "pdf portfolio",
        "pdf attachments zip",
      ],
      copy: {
        example: "portfolio.pdf → brief.pdf + rates.csv, or one ZIP when several are embedded",
        howTo: [
          "Drop one PDF with embedded files",
          "Let the extractor read the EmbeddedFiles name tree",
          "Download the file, or the ZIP when the PDF carries several attachments",
        ],
        faq: [
          {
            q: "Where do the attachments come from?",
            a: "The extractor reads the PDF's EmbeddedFiles name tree and every file specification stream it can decode. It does not search page text or hidden layers.",
          },
          {
            q: "Why is there a ZIP?",
            a: "A job returns one artifact. One attachment is downloaded under its own safe name; two or more are bundled in a ZIP that keeps their relative folders.",
          },
        ],
      },
    },
  ],
})
