import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_PATTERN = "{name}-{index}.{ext}"
const DEFAULT_START = 1
const DEFAULT_PADDING = 3
const DEFAULT_ARCHIVE_NAME = "renamed.zip"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Batch Rename page. The pattern tokens, start index,
 * 1–8 width and archive name keep their old ids and defaults. Folder drops
 * keep their parent paths in the output ZIP.
 */
export const meta = defineMeta({
  id: "batch-rename",
  kind: "job",
  icon: "rename",
  fields: {
    pattern: F.text("Name pattern", DEFAULT_PATTERN, {
      hint: "Use {name}, {index}, and {ext}. The index is padded to the width below.",
    }),
    start: F.number("Start index", DEFAULT_START, { min: 1, step: 1 }),
    padding: F.number("Index width", DEFAULT_PADDING, { min: 1, max: 8, step: 1 }),
    archiveName: F.text("Archive name", DEFAULT_ARCHIVE_NAME, {
      hint: "A .zip extension is added when you leave it off.",
    }),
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
  primaryAction: "Rename",
  produces: { type: "files", tokens: ["zip"], arity: "one" },
  presets: [
    {
      slug: "batch-rename",
      name: "Batch Rename",
      description: "Rename a batch with a pattern and download the renamed files as one ZIP.",
      category: "files",
      keywords: ["batch rename", "rename files", "numbered files", "rename photos"],
      copy: {
        example: "IMG_001.jpg … IMG_020.jpg → trip-001.jpg … trip-020.jpg",
        howTo: [
          "Drop the files or folder you want to rename",
          "Type a pattern with {name}, {index} and {ext}",
          "Rename, then download the ZIP of renamed copies",
        ],
        faq: [
          {
            q: "Are my original files changed?",
            a: "No. Renamed copies are written into a new ZIP; the originals stay where they are.",
          },
          {
            q: "What happens when two names collide?",
            a: "The later file gets a -2, -3 suffix so nothing in the ZIP is overwritten.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const start = Math.max(1, Math.round(numberOption(options["start"], DEFAULT_START)))
    const padding = Math.min(
      8,
      Math.max(1, Math.round(numberOption(options["padding"], DEFAULT_PADDING))),
    )
    return {
      pattern: options["pattern"] ?? DEFAULT_PATTERN,
      start,
      padding,
      archiveName: options["archiveName"] ?? DEFAULT_ARCHIVE_NAME,
    }
  },
})
