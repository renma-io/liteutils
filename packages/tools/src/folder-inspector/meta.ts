import { F, defineMeta } from "@liteutils/toolkit"

const sortOption = (value: string | undefined): "count" | "size" | "name" =>
  value === "size" || value === "name" ? value : "count"

/**
 * Replaces the frozen Folder Map page. The job stays on the main thread
 * because `webkitRelativePath` is lost through worker structured cloning; the
 * existing folder drop already hands full File objects to the main thread.
 */
export const meta = defineMeta({
  id: "folder-inspector",
  kind: "job",
  icon: "folder",
  fields: {
    sortBy: F.choice(
      "Sort table by",
      "count",
      [
        ["count", "Files"],
        ["size", "Size"],
        ["name", "Name"],
      ],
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
  primaryAction: "Map folder",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "folder-inspector",
      name: "Folder Overview",
      description: "Count files by type across a dropped folder, with sizes and share of the total.",
      category: "files",
      alsoIn: ["utilities"],
      keywords: ["folder inspector", "folder map", "count files", "folder size by type"],
      copy: {
        example: "project/ → 42 images, 8 PDFs, 3 videos",
        howTo: [
          "Drop a whole folder onto the page",
          "Pick how the table is sorted",
          "Read the file, folder, size and share counts",
        ],
        faq: [
          {
            q: "Does it upload the folder?",
            a: "No. The browser reads names, sizes and relative paths locally; no file contents are read.",
          },
          {
            q: "Why does it ask for a folder instead of loose files?",
            a: "Loose files arrive without relative paths, so the page cannot tell which folder they came from.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    sortBy: sortOption(options["sortBy"]),
  }),
})
