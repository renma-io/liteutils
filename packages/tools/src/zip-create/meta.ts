import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ARCHIVE_NAME = "archive.zip"
const DEFAULT_LEVEL = "6"
const LEVELS = ["1", "6", "9"] as const
type Level = (typeof LEVELS)[number]

const levelOption = (value: string | undefined): Level =>
  LEVELS.find((level) => level === value?.trim()) ?? DEFAULT_LEVEL

/**
 * Replaces the frozen Zip Box page. The archive-name and compression ids,
 * defaults and 1/6/9 choices are kept for saved recipes; folder paths from a
 * folder drop are preserved because the job reads `webkitRelativePath` on the
 * main thread.
 */
export const meta = defineMeta({
  id: "zip-create",
  kind: "job",
  icon: "archive",
  fields: {
    archiveName: F.text("Archive name", DEFAULT_ARCHIVE_NAME, {
      hint: "A .zip extension is added when you leave it off.",
    }),
    level: F.choice(
      "Compression",
      DEFAULT_LEVEL,
      [
        ["1", "Fastest"],
        ["6", "Balanced"],
        ["9", "Smallest"],
      ],
      { hint: "Deflate level. Balanced is a good default for mixed files." },
    ),
  },
  accepts: {
    tokens: ["any"],
    mimes: ["*/*"],
    extensions: [],
    multiple: true,
    min: 1,
    max: 500,
  },
  sample: "zip",
  primaryAction: "Create ZIP",
  produces: { type: "files", tokens: ["zip"], arity: "one" },
  presets: [
    {
      slug: "zip-create",
      name: "ZIP Creator",
      description: "Bundle loose files or a whole folder into one ZIP without uploading anything.",
      category: "files",
      keywords: ["create zip", "zip folder", "bundle files", "zip archive"],
      copy: {
        example: "20 photos + notes.txt → archive.zip",
        howTo: [
          "Drop the files or folder you want to bundle",
          "Name the archive and pick a compression level",
          "Create the ZIP, then download it",
        ],
        faq: [
          {
            q: "Does a dropped folder keep its structure?",
            a: "Yes. Folder drops keep their relative paths inside the ZIP; loose files sit at the root.",
          },
          {
            q: "Is every file compressed?",
            a: "Already-compressed files may get larger when deflated, so fflate stores entries when compression does not help.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    archiveName: options["archiveName"] ?? DEFAULT_ARCHIVE_NAME,
    level: levelOption(options["level"]),
  }),
})
