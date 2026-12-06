import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_BYTES = 256

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Hex Peek page. The search field, the 16–4,096 byte range
 * and the 4 KB read ceiling keep their old behaviour.
 */
export const meta = defineMeta({
  id: "hex-viewer",
  kind: "job",
  icon: "code",
  fields: {
    search: F.text("Search", "", {
      hint: "Plain text or hex bytes such as 89 50 4E 47. Scans the first 4 KB.",
      placeholder: "PNG",
    }),
    bytes: F.number("Bytes to show", DEFAULT_BYTES, {
      min: 16,
      max: 4096,
      step: 16,
      hint: "The dump never reads past the first 4 KB of the file.",
    }),
  },
  accepts: {
    tokens: ["any"],
    mimes: ["*/*"],
    extensions: [],
    multiple: false,
    min: 1,
  },
  sample: "zip",
  primaryAction: "View hex",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "hex-viewer",
      name: "Hex Viewer",
      description: "Read the first 4 KB of any file as hex and ASCII, with text or byte search.",
      category: "files",
      keywords: ["hex viewer", "hex dump", "binary viewer", "byte inspector"],
      copy: {
        example: "unknown.bin → 89 50 4E 47 0D 0A 1A 0A",
        howTo: [
          "Drop the file you want to inspect",
          "Choose how many bytes to show",
          "Optionally search for text or a hex byte sequence",
        ],
        faq: [
          {
            q: "Can I edit the bytes?",
            a: "No. Hex Viewer is a read-only preview of the first 4 KB, not a hex editor.",
          },
          {
            q: "How do I search for bytes?",
            a: "Type plain text, or a spaced hex sequence such as 50 4B 03 04, in the Search field.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const parsed = numberOption(options["bytes"], DEFAULT_BYTES)
    return {
      search: options["search"] ?? "",
      bytes: Math.min(4096, Math.max(16, Math.round(parsed))),
    }
  },
})
