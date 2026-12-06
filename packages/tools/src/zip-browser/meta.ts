import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_MAX_ENTRIES = 200

/**
 * Replaces the frozen Archive Look page. `maxEntries` keeps its id, default
 * and 10–2,000 range so a saved recipe still means the same thing.
 */
export const meta = defineMeta({
  id: "zip-browser",
  kind: "job",
  icon: "archive",
  fields: {
    maxEntries: F.number("Entries to show", DEFAULT_MAX_ENTRIES, {
      min: 10,
      max: 2000,
      step: 10,
      hint: "Stops very large archives from flooding the receipt.",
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
  primaryAction: "Browse",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "zip-browser",
      name: "Archive Browser",
      description: "Look inside a ZIP as a folder tree, including one level of nested archives.",
      category: "files",
      keywords: ["zip browser", "archive viewer", "inspect zip", "zip contents"],
      copy: {
        example: "assets.zip → images/ (18), fonts/ (4), readme.txt",
        howTo: [
          "Drop the ZIP you want to look inside",
          "Choose how many entries the tree should show",
          "Browse the folders; nothing is extracted",
        ],
        faq: [
          {
            q: "Does the browser open nested ZIPs?",
            a: "Yes, one level deep. Each nested archive is listed inside its parent entry.",
          },
          {
            q: "Can I see file contents?",
            a: "No. Archive Browser reports names, folders and sizes; use ZIP Extractor to take files out.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const parsed = Number.parseFloat(options["maxEntries"] ?? "")
    const value = Number.isFinite(parsed) ? Math.round(parsed) : DEFAULT_MAX_ENTRIES
    return { maxEntries: Math.min(2000, Math.max(10, value)) }
  },
})
