import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ALGORITHM = "SHA-256"
const ALGORITHMS = ["SHA-256", "SHA-512", "SHA-1"] as const
type DuplicateAlgorithm = (typeof ALGORITHMS)[number]

const algorithmOption = (value: string | undefined): DuplicateAlgorithm =>
  ALGORITHMS.find((algorithm) => algorithm === value?.trim().toUpperCase()) ??
  DEFAULT_ALGORITHM

/**
 * Replaces the frozen Duplicate Hunt page. The algorithm ids and default are
 * preserved; names are never compared, only the content hash.
 */
export const meta = defineMeta({
  id: "duplicate-files",
  kind: "job",
  icon: "copy",
  fields: {
    algorithm: F.choice(
      "Hash",
      DEFAULT_ALGORITHM,
      [
        ["SHA-256", "SHA-256"],
        ["SHA-512", "SHA-512"],
        ["SHA-1", "SHA-1"],
      ],
      { control: "segmented", hint: "Content hash only. File names are never compared." },
    ),
  },
  accepts: {
    tokens: ["any"],
    mimes: ["*/*"],
    extensions: [],
    multiple: true,
    min: 1,
  },
  sample: "zip",
  primaryAction: "Find duplicates",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "duplicate-files",
      name: "Duplicate File Finder",
      description: "Find files with identical content and see how much space the extra copies use.",
      category: "files",
      keywords: ["duplicate files", "find duplicates", "duplicate finder", "same file"],
      copy: {
        example: "2,000 photos → 38 duplicates → 420 MB recoverable",
        howTo: [
          "Drop every file you want to check",
          "Pick a content hash",
          "Read the duplicate groups and recoverable size",
        ],
        faq: [
          {
            q: "Are file names compared?",
            a: "No. Two files with different names are still duplicates when their bytes match.",
          },
          {
            q: "Does it delete anything?",
            a: "No. The report only groups copies; you choose what to remove outside the tool.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    algorithm: algorithmOption(options["algorithm"]),
  }),
})
