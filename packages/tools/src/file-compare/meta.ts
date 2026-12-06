import { defineMeta } from "@liteutils/toolkit"

/**
 * Replaces the frozen File Match page. It has no options: two staged files are
 * compared byte-for-byte and by SHA-256.
 */
export const meta = defineMeta({
  id: "file-compare",
  kind: "job",
  icon: "diff",
  fields: {},
  accepts: {
    tokens: ["any"],
    mimes: ["*/*"],
    extensions: [],
    multiple: true,
    min: 1,
  },
  sample: "zip",
  primaryAction: "Compare",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "file-compare",
      name: "File Compare",
      description:
        "Check whether two files are byte-for-byte identical and find the first difference.",
      category: "files",
      keywords: ["compare files", "file diff", "same file", "binary compare"],
      copy: {
        example: "a.pdf vs b.pdf → different at byte 1,204",
        howTo: [
          "Drop two files",
          "Compare their bytes and SHA-256 hashes",
          "Read the verdict and the first differing offset",
        ],
        faq: [
          {
            q: "Are file names or dates compared?",
            a: "No. Only the bytes count, so a renamed copy can still be identical.",
          },
          {
            q: "What if the files have different lengths?",
            a: "The shared prefix is compared first; when it matches, the shorter file is reported as a prefix.",
          },
        ],
      },
    },
  ],
  legacyOptions: (_options, _legacySlug) => ({}),
})
