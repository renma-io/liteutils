import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ALGORITHM = "SHA-256"
const ALGORITHMS = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const
type FileHashAlgorithm = (typeof ALGORITHMS)[number]

const algorithmOption = (value: string | undefined): FileHashAlgorithm =>
  ALGORITHMS.find((algorithm) => algorithm === value?.trim().toUpperCase()) ??
  DEFAULT_ALGORITHM

const booleanOption = (value: string | undefined): boolean => {
  const normal = value?.trim().toLowerCase()
  return normal === "true" || normal === "on" || normal === "1"
}

/**
 * Replaces the frozen Checksum page. Algorithm ids, the uppercase toggle and
 * the SHA-256 default keep their old meaning for saved recipes.
 */
export const meta = defineMeta({
  id: "file-hash",
  kind: "job",
  icon: "hash",
  fields: {
    algorithm: F.choice(
      "Algorithm",
      DEFAULT_ALGORITHM,
      [
        ["SHA-1", "SHA-1"],
        ["SHA-256", "SHA-256"],
        ["SHA-384", "SHA-384"],
        ["SHA-512", "SHA-512"],
      ],
      { control: "segmented" },
    ),
    uppercase: F.toggle("Uppercase hex", false),
  },
  accepts: {
    tokens: ["any"],
    mimes: ["*/*"],
    extensions: [],
    multiple: true,
    min: 1,
  },
  sample: "zip",
  primaryAction: "Hash",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "file-hash",
      name: "File Hash",
      description: "Compute SHA-256, SHA-384, SHA-512 or SHA-1 checksums for any file.",
      category: "files",
      keywords: ["file hash", "checksum", "sha256", "verify download"],
      copy: {
        example: "installer.dmg → SHA-256 9f2c…",
        howTo: [
          "Drop one or more files",
          "Pick a hash algorithm",
          "Compare the full checksum with the published value",
        ],
        faq: [
          {
            q: "Which algorithm should I use?",
            a: "SHA-256 is the common default; use SHA-512 for a longer digest or SHA-1 only when an old checksum requires it.",
          },
          {
            q: "Does the checksum leave my device?",
            a: "No. Web Crypto hashes the bytes in this tab and the file is never uploaded.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    algorithm: algorithmOption(options["algorithm"]),
    uppercase: booleanOption(options["uppercase"]),
  }),
})
