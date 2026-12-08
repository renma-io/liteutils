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
    view: F.choice(
      "View",
      "types",
      [
        ["types", "Type summary"],
        ["files", "File list"],
      ],
      { control: "segmented", hint: "A folder summary by type, or one row per staged file." },
    ),
    sortBy: F.choice("Sort table by", "count", [
      ["count", "Files"],
      ["size", "Size"],
      ["name", "Name"],
    ]),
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
      description:
        "Count files by type across a dropped folder, with sizes and share of the total.",
      category: "files",
      alsoIn: ["utilities"],
      keywords: ["folder inspector", "folder map", "count files", "folder size by type"],
      locked: { view: "types" },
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
    {
      slug: "file-size-analyzer",
      name: "File Size Analyzer",
      description:
        "List staged files from largest to smallest, with totals, shares and the largest item first.",
      category: "files",
      keywords: [
        "file size analyzer",
        "largest files",
        "file size report",
        "disk usage",
        "sort files by size",
      ],
      locked: { view: "files", sortBy: "size" },
      copy: {
        example:
          "a design export folder → the five biggest files first, with their share of the total",
        howTo: [
          "Drop one or more files, or a whole folder",
          "Read the total, largest and smallest sizes",
          "Use the share column to see what is worth archiving",
        ],
        faq: [
          {
            q: "Does it read file contents?",
            a: "No. It uses the names, sizes and MIME types the browser already exposes. Nothing is opened, hashed or uploaded.",
          },
          {
            q: "Why is a folder's total different from the disk size?",
            a: "The browser reports the size of each staged file, not the folder's allocation on disk or the size of unselected files. Use Folder Overview when you need counts by type.",
          },
          {
            q: "Can I sort another way?",
            a: "This preset fixes the order to largest first because that is the question a size analyzer answers. Folder Overview keeps the count, size and name sort choices.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    view: "types",
    sortBy: sortOption(options["sortBy"]),
  }),
})
