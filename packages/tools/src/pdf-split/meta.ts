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
      ],
      { control: "segmented" },
    ),
    ranges: F.text("Ranges", DEFAULT_RANGES, {
      hint: "One PDF per comma-separated range. Use 1-3, 4-8 or simply 1, 3, 5.",
    }),
    chunkSize: F.number("Pages per file", DEFAULT_CHUNK_SIZE, {
      min: 1,
      max: 500,
      step: 1,
      hint: "Used when Split by is Every N pages.",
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
  primaryAction: "Split",
  produces: { type: "files", tokens: ["pdf"], arity: "many" },
  presets: [
    {
      slug: "pdf-split",
      name: "Split PDF",
      description: "Break one PDF into separate files by page range, single page or fixed chunks.",
      category: "pdf",
      keywords: ["split pdf", "pdf splitter", "separate pdf pages", "extract pdf pages"],
      featured: true,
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
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: choiceOption(options["mode"], "ranges", ["ranges", "each", "chunks"]),
    ranges: options["ranges"] ?? DEFAULT_RANGES,
    chunkSize: Math.min(
      500,
      Math.max(1, Math.floor(numberOption(options["chunkSize"], DEFAULT_CHUNK_SIZE))),
    ),
  }),
})
