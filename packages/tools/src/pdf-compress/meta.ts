import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_OUTPUT_NAME = "compressed.pdf"

const choiceOption = <V extends string>(
  value: string | undefined,
  fallback: V,
  allowed: ReadonlyArray<V>,
): V => {
  if (value === undefined) return fallback
  return allowed.includes(value as V) ? (value as V) : fallback
}

/**
 * Replaces the frozen Paper Press page. "Balanced" keeps the document info
 * and "Smallest" clears it, exactly as the old run did; the output name and
 * the explanation still use the frozen wording.
 */
export const meta = defineMeta({
  id: "pdf-compress",
  kind: "job",
  icon: "compress",
  fields: {
    level: F.choice(
      "Compression",
      "balanced",
      [
        ["balanced", "Balanced — keep document info"],
        ["smallest", "Smallest — remove document info"],
      ],
      { control: "segmented" },
    ),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME, {
      hint: "The original file is never changed.",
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
  primaryAction: "Compress",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-compress",
      name: "Compress PDF",
      description: "Shrink a PDF's file structure while keeping its text selectable.",
      category: "pdf",
      keywords: ["compress pdf", "reduce pdf size", "shrink pdf", "pdf compressor"],
      copy: {
        example: "12 MB report → a leaner copy",
        howTo: [
          "Drop the PDF you want to shrink",
          "Choose Balanced to keep document info or Smallest to clear it",
          "Compress, then download the new file",
        ],
        faq: [
          {
            q: "Will the text turn blurry?",
            a: "No. This pass tightens the file structure and leaves text selectable; images are not recompressed.",
          },
          {
            q: "Why did the output get larger?",
            a: "Some PDFs are already tightly packed. Keep the original when size is the only concern.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    level: choiceOption(options["level"], "balanced", ["balanced", "smallest"]),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
