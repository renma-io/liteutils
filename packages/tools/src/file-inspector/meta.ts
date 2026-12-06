import { F, defineMeta } from "@liteutils/toolkit"

const INSPECT = "inspect"
const TYPES = "types"

/**
 * Replaces both frozen file inspectors. File Peek inspects one file in depth;
 * Type Sniff lists the detected type for every staged file. The shared mode
 * field is locked by each preset, so the implementation has one code path and
 * saved recipes keep their old slug.
 */
export const meta = defineMeta({
  id: "file-inspector",
  kind: "job",
  icon: "eye",
  fields: {
    mode: F.choice(
      "Mode",
      INSPECT,
      [
        [INSPECT, "Single file"],
        [TYPES, "Type sniffing"],
      ],
      { control: "segmented" },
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
  primaryAction: "Inspect",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "file-inspector",
      name: "File Inspector",
      description: "Read a file's signature, MIME type, size and magic bytes without guessing.",
      category: "files",
      keywords: ["file inspector", "file type", "magic bytes", "file metadata"],
      locked: { mode: INSPECT },
      copy: {
        example: "unknown.bin → ZIP archive, 48 KB, 50 4B 03 04",
        howTo: [
          "Drop the file you want to identify",
          "Read its signature, MIME type and metadata",
          "Copy the magic bytes or the report",
        ],
        faq: [
          {
            q: "Does the extension decide the type?",
            a: "No. The report reads the magic bytes first and only mentions the extension when it disagrees.",
          },
          {
            q: "Is the file uploaded?",
            a: "No. Only the first 32 bytes are read, locally in this tab.",
          },
        ],
      },
    },
    {
      slug: "file-type-detector",
      name: "File Type Detector",
      description:
        "Identify several files by their contents, even when the names have no extension.",
      category: "files",
      keywords: ["file type detector", "identify file", "magic bytes", "mime detector"],
      locked: { mode: TYPES },
      copy: {
        example: "no-extension, scan.bin → PDF document + ZIP archive",
        howTo: [
          "Drop one or more files",
          "Read the content-detected type for each",
          "Watch for extensions that disagree with the bytes",
        ],
        faq: [
          {
            q: "How many formats are recognised?",
            a: "Common images, PDF, ZIP, GZIP, audio, video and ELF binaries; anything else is reported as unknown.",
          },
          {
            q: "Why does a file show a different type than its name?",
            a: "Content wins. The note beside the type points out when the extension promised something else.",
          },
        ],
      },
    },
  ],
  legacyOptions: (_options, legacySlug) => ({
    mode: legacySlug === "file-type-detector" ? TYPES : INSPECT,
  }),
})
