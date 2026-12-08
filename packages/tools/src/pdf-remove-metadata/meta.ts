import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_OUTPUT = "no-metadata.pdf"

/**
 * The PDF inspector produces text, so this cleaner needs its own file job.
 * `clearDocumentInfo` empties the Info dictionary and the optional XMP pass
 * removes the catalog Metadata stream, matching what a metadata scan reports.
 */
export const meta = defineMeta({
  id: "pdf-remove-metadata",
  kind: "job",
  icon: "shield",
  fields: {
    removeXmp: F.toggle("Remove XMP packet", true, {
      hint: "Also removes the XML metadata stream used by PDF/A and some editors.",
    }),
    outputName: F.text("Output name", DEFAULT_OUTPUT, {
      hint: "The original PDF is never changed.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Remove metadata",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-remove-metadata",
      name: "Remove PDF Metadata",
      description:
        "Clear a PDF's title, author, subject, keywords, creator and producer, plus its XMP packet.",
      category: "pdf",
      alsoIn: ["security"],
      keywords: ["remove pdf metadata", "pdf metadata cleaner", "strip pdf info", "pdf privacy"],
      defaults: { removeXmp: true, outputName: DEFAULT_OUTPUT },
      copy: {
        example: "a report with an author and XMP packet → a clean PDF copy",
        howTo: [
          "Drop the PDF whose document information you want to clear",
          "Keep Remove XMP packet on unless another tool needs it",
          "Remove the metadata, then download the new PDF",
        ],
        faq: [
          {
            q: "Does this remove watermarks or visible text?",
            a: "No. It clears document metadata only. Page content, annotations and visible marks are left exactly as they are.",
          },
          {
            q: "Is the PDF signed?",
            a: "Removing metadata changes the file, so an existing digital signature will no longer validate. Make a copy for metadata cleaning when a signed original matters.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    removeXmp: options["removeXmp"] === "false" ? false : true,
    outputName: options["outputName"] ?? DEFAULT_OUTPUT,
  }),
})
