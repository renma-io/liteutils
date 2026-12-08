import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_RANGES = "1-2, 3"
const DEFAULT_CHUNK_SIZE = 2

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const choiceOption = <V extends string>(
  value: string | undefined,
  fallback: V,
  allowed: ReadonlyArray<V>,
): V => {
  if (value === undefined) return fallback
  return allowed.includes(value as V) ? (value as V) : fallback
}

/**
 * Replaces the frozen Paper Split page. The mode, range and chunk options keep
 * their old ids and defaults, so a saved recipe normalizes to the same split.
 * The newer presets add one-file extraction, odd/even selection and range
 * removal on the same page copier.
 */
export const meta = defineMeta({
  id: "pdf-split",
  kind: "job",
  icon: "split",
  fields: {
    mode: F.choice(
      "Split by",
      "ranges",
      [
        ["ranges", "Page ranges"],
        ["each", "Every page"],
        ["chunks", "Every N pages"],
        ["extract", "Extract one PDF"],
        ["odd-even", "Odd or even"],
        ["remove", "Remove ranges"],
      ],
      { control: "select" },
    ),
    ranges: F.text("Ranges", DEFAULT_RANGES, {
      hint: "One PDF per comma-separated range. Extract and Remove use the same page grammar.",
    }),
    chunkSize: F.number("Pages per file", DEFAULT_CHUNK_SIZE, {
      min: 1,
      max: 500,
      step: 1,
      visibleWhen: { field: "mode", is: ["chunks"] },
      hint: "Used when Split by is Every N pages.",
    }),
    parity: F.choice(
      "Pages",
      "odd",
      [
        ["odd", "Odd pages"],
        ["even", "Even pages"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["odd-even"] } },
    ),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Split",
  produces: { type: "files", tokens: ["pdf"], arity: "many" },
  presets: [
    {
      slug: "pdf-split",
      name: "Split PDF",
      description: "Break one PDF into separate files by page range, single page or fixed chunks.",
      category: "pdf",
      alsoIn: [],
      keywords: ["split pdf", "pdf splitter", "separate pdf pages", "extract pdf pages"],
      featured: true,
      defaults: { mode: "ranges", ranges: DEFAULT_RANGES },
      copy: {
        example: "report.pdf, pages 1-2 and 3 → two PDFs",
        howTo: [
          "Drop the PDF you want to split",
          "Pick page ranges, every page or a fixed chunk size",
          "Split, then download each new PDF",
        ],
        faq: [
          {
            q: "Can I split a scanned PDF?",
            a: "Yes. Splitting works page by page and does not need a text layer.",
          },
          {
            q: "What happens to pages I leave out?",
            a: "Only the pages named in your ranges become output files. The original stays untouched.",
          },
        ],
      },
    },
    {
      slug: "pdf-extract",
      name: "Extract Pages",
      description:
        "Pull selected pages out of a PDF into one new file while leaving every other page behind.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "extract pdf pages",
        "pull pages from pdf",
        "pdf page extractor",
        "save pdf pages",
      ],
      defaults: { mode: "extract", ranges: "1-3" },
      locked: { mode: "extract" },
      copy: {
        example: "report.pdf, pages 2-4 → report-pages-2-4.pdf",
        howTo: [
          "Drop the source PDF",
          "Enter the pages to keep, such as 2-4 or 1, 5, 8",
          "Extract, then download the single new PDF",
        ],
        faq: [
          {
            q: "How is this different from Split PDF?",
            a: "Split PDF writes one file per range. Extract merges every selected page into one PDF, so a chapter can be saved as a single document.",
          },
          {
            q: "Are page numbers one-based?",
            a: "Yes. Page 1 is the first page, matching what a PDF reader shows. Repeated pages in the list are included once.",
          },
        ],
      },
    },
    {
      slug: "pdf-extract-odd-even",
      name: "Extract Odd or Even Pages",
      description:
        "Save only the odd or only the even pages of a PDF as one new document for scanning workflows.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "extract odd pages",
        "extract even pages",
        "odd even pdf",
        "separate scanned pages",
      ],
      defaults: { mode: "odd-even", parity: "odd" },
      locked: { mode: "odd-even" },
      copy: {
        example: "A two-sided scan → report-odd-pages.pdf",
        howTo: ["Drop the PDF", "Choose odd or even pages", "Extract, then download the new PDF"],
        faq: [
          {
            q: "Why separate odd and even pages?",
            a: "A duplex scanner sometimes saves the fronts and backs in separate passes. Extracting one parity gives you a clean sequence to recombine or review.",
          },
          {
            q: "What if the PDF has only one page?",
            a: "Odd pages succeeds with that page; even pages returns a notice because there is nothing to extract.",
          },
        ],
      },
    },
    {
      slug: "pdf-delete-blank",
      name: "Remove Pages by Range",
      description:
        "Delete one or more page ranges from a PDF and save the remaining pages as a new document.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "remove pdf pages",
        "delete pages from pdf",
        "drop pdf pages",
        "pdf range removal",
      ],
      defaults: { mode: "remove", ranges: "1" },
      locked: { mode: "remove" },
      copy: {
        example: "report.pdf, remove 1-2 → report-pages-3-8.pdf",
        howTo: [
          "Drop the source PDF",
          "Enter the pages to remove, such as 1-2 or 4, 7",
          "Remove them, then download the shortened PDF",
        ],
        faq: [
          {
            q: "Does it detect blank pages automatically?",
            a: "No. This page removes the ranges you name, which is safer than guessing: a scanned page with no text is not necessarily blank.",
          },
          {
            q: "Can I remove every page?",
            a: "No. The tool returns a notice instead of writing an empty PDF. Leave at least one page.",
          },
        ],
      },
    },
    {
      slug: "pdf-delete-pages",
      name: "Delete Pages",
      description:
        "Remove the pages you name from a PDF and download the rest as one new document.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "delete pdf pages",
        "remove pages from pdf",
        "pdf page remover",
        "delete page from pdf",
      ],
      defaults: { mode: "remove", ranges: "1" },
      locked: { mode: "remove" },
      copy: {
        example: "handbook.pdf, delete 2 and 5 → one PDF with the other pages",
        howTo: [
          "Drop the PDF you want to shorten",
          "Enter the pages to delete, such as 2, 5 or 3-4",
          "Delete, then download the remaining pages",
        ],
        faq: [
          {
            q: "What happens to the deleted pages?",
            a: "They are left out of the new document entirely. The original PDF stays untouched, so you can start again with a different selection.",
          },
          {
            q: "Can I delete every page?",
            a: "No. The tool stops with a notice instead of writing an empty PDF. Keep at least one page.",
          },
          {
            q: "Does it renumber the pages that remain?",
            a: "No. The remaining pages keep their original printed page numbers and their order; only the PDF's page count changes.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: choiceOption(options["mode"], "ranges", ["ranges", "each", "chunks"]),
    ranges: options["ranges"] ?? DEFAULT_RANGES,
    parity: choiceOption(options["parity"], "odd", ["odd", "even"]),
    chunkSize: Math.min(
      500,
      Math.max(1, Math.floor(numberOption(options["chunkSize"], DEFAULT_CHUNK_SIZE))),
    ),
  }),
})
