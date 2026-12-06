import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_OUTPUT_NAME = "merged.pdf"

/**
 * Replaces the frozen Paper Stack page. The option id, default and output
 * extension match the old form so saved recipes migrate through
 * `legacyOptions`.
 */
export const meta = defineMeta({
  id: "pdf-merge",
  kind: "job",
  icon: "merge",
  fields: {
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME, {
      hint: "PDFs merge in the order they were staged.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Merge",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-merge",
      name: "Merge PDF",
      description: "Combine two or more PDFs into one document, in the order you stage them.",
      category: "pdf",
      keywords: ["merge pdf", "combine pdf files", "join pdfs", "pdf merger"],
      featured: true,
      copy: {
        example: "cover.pdf + invoice.pdf → merged.pdf",
        howTo: [
          "Drop two or more PDFs",
          "Drag the files into the order you want",
          "Merge, then download the single PDF",
        ],
        faq: [
          {
            q: "Are my PDFs uploaded?",
            a: "No. The files are read, merged and written in this tab; the bytes never leave the device.",
          },
          {
            q: "Do links and bookmarks survive the merge?",
            a: "Page content is copied into the new document. Interactive navigation may point at the original file, so check it before sharing.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
