import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ENTRIES = ""

/**
 * Replaces the frozen Zip Open page. The Entries textarea keeps its id and
 * grammar: `[x] path`, `+ path`, `- path`, a bare path, or `all`.
 */
export const meta = defineMeta({
  id: "zip-tool",
  kind: "job",
  icon: "archive",
  fields: {
    entries: F.text("Entries to extract", DEFAULT_ENTRIES, {
      multiline: true,
      placeholder: "notes/readme.txt\ndata/people.csv",
      hint: "Leave blank for every entry. Paste the [x] lines from the receipt, one entry per line.",
    }),
  },
  accepts: {
    tokens: ["zip"],
    mimes: ["application/zip"],
    extensions: [".zip"],
    multiple: false,
    min: 1,
  },
  sample: "zip",
  primaryAction: "Extract",
  produces: { type: "files", tokens: ["zip"], arity: "one" },
  presets: [
    {
      slug: "zip-tool",
      name: "ZIP Extractor",
      description: "Pick entries from a ZIP and download just those files as a smaller archive.",
      category: "files",
      keywords: ["extract zip", "open zip", "unzip online", "zip extractor"],
      copy: {
        example: "archive.zip → notes/readme.txt + data/people.csv",
        howTo: [
          "Drop the ZIP you want to open",
          "Leave Entries blank for everything, or paste the paths to keep",
          "Extract, then download the selected-files ZIP",
        ],
        faq: [
          {
            q: "Does extraction write files to my disk?",
            a: "No. The selected entries are read in memory and written into a new ZIP that you download.",
          },
          {
            q: "How do I select only some entries?",
            a: "Paste the [x] lines from the receipt, one per line, or use a glob such as photos/*.jpg.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    entries: options["entries"] ?? DEFAULT_ENTRIES,
  }),
})
