import { F, defineMeta } from "@liteutils/toolkit"

/**
 * One read-only PDF inspector serves the metadata and size rows. Both views
 * produce JSON text; the size view adds a byte breakdown. `pdf-remove-metadata`
 * is deliberately not here: a cleaner returns a PDF file, and one `produces`
 * contract cannot honestly be both text and files.
 */
export const meta = defineMeta({
  id: "pdf-inspector",
  kind: "job",
  icon: "search",
  fields: {
    view: F.choice("View", "metadata", [
      ["metadata", "Metadata"],
      ["size", "Size breakdown"],
    ]),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Inspect",
  produces: { type: "text", format: "json" },
  presets: [
    {
      slug: "pdf-inspector",
      name: "PDF Metadata",
      description:
        "Read a PDF's title, author, dates, page sizes, tags and embedded attachments as JSON.",
      category: "pdf",
      keywords: ["pdf metadata", "pdf properties", "read pdf info", "pdf author", "pdf inspector"],
      locked: { view: "metadata" },
      copy: {
        example: "A report.pdf → title, author, producer, page sizes and feature flags",
        howTo: [
          "Drop one PDF",
          "Inspect the document info and page summary",
          "Read or download the JSON receipt",
        ],
        faq: [
          {
            q: "Does it change the PDF?",
            a: "No. The file is parsed read-only in the tab and the JSON is generated from its objects. The original bytes are never rewritten.",
          },
          {
            q: "Which fields are shown?",
            a: "The standard document information entries (title, author, subject, keywords, creator, producer and dates), the page-size summary, tags, language, PDF/A and PDF/UA declarations, form fields and attachments.",
          },
          {
            q: "Why is my password-protected PDF rejected?",
            a: "The inspector needs to read the document objects. Save an unlocked copy first; it does not guess or crack passwords.",
          },
        ],
      },
    },
    {
      slug: "pdf-size-analyzer",
      name: "PDF Size Analyzer",
      description:
        "See what makes a PDF large: page content, images, fonts, attachments and file overhead.",
      category: "pdf",
      keywords: [
        "pdf size analyzer",
        "why is my pdf large",
        "pdf size breakdown",
        "pdf images size",
        "pdf font size",
      ],
      locked: { view: "size" },
      copy: {
        example: "A 12 MB scan → 10.8 MB images, 0.6 MB content, 0.6 MB overhead",
        howTo: [
          "Drop one PDF",
          "Read the file-size metric and the stream breakdown",
          "Use the largest category to decide what to compress first",
        ],
        faq: [
          {
            q: "Why do the categories not add up to the file size?",
            a: "The table groups encoded stream bytes. The remaining bytes are the header, cross-reference tables, object dictionaries and other structural overhead, shown as File overhead.",
          },
          {
            q: "Does it decode images?",
            a: "No. It reads each stream's encoded size, so a Flate or JPEG-compressed image is counted as stored. That is the size you would save by recompressing it.",
          },
          {
            q: "Can it tell me which image to remove?",
            a: "It points at the images category as a whole. Use the PDF image extractor when you need the individual images, then decide which one to replace.",
          },
        ],
      },
    },
  ],
})
