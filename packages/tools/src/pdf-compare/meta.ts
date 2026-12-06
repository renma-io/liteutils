import { F, defineMeta } from "@liteutils/toolkit"

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

const numberOption = (value: string | undefined, fallback: number): number => {
  const parsed = Number.parseFloat(value ?? "")
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Paper Compare page. Mode, comparison DPI, the
 * include-unchanged toggle and output name keep their old ids and defaults.
 */
export const meta = defineMeta({
  id: "pdf-compare",
  kind: "job",
  icon: "diff",
  fields: {
    mode: F.choice(
      "View",
      "summary",
      [
        ["summary", "Summary report"],
        ["side-by-side", "Side by side"],
        ["difference", "Difference"],
      ],
    ),
    dpi: F.number("Comparison resolution", 96, {
      min: 48,
      max: 200,
      step: 1,
      unit: "DPI",
      hint: "Used by side-by-side and difference views.",
    }),
    includeUnchanged: F.toggle("Include unchanged pages", false),
    outputName: F.text("Output name", "comparison.pdf"),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
  },
  sample: "pdf",
  primaryAction: "Compare",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-compare",
      name: "Compare PDFs",
      description: "Compare two PDFs by their text layer, with an optional side-by-side or difference report.",
      category: "pdf",
      alsoIn: ["files"],
      keywords: ["compare pdf", "pdf diff", "pdf difference", "side by side pdf", "version compare"],
      copy: {
        example: "v1.pdf vs v2.pdf → page 3 changed",
        howTo: [
          "Drop the first PDF and, optionally, the second",
          "Choose Summary for text only, or Side by side / Difference for page images",
          "Download the comparison report PDF",
        ],
        faq: [
          {
            q: "Does it compare scans?",
            a: "Only pages with a text layer; image-only scans need OCR first. Pages without text are listed rather than guessed at.",
          },
          {
            q: "Why is only one PDF allowed to be missing?",
            a: "One PDF is compared with itself so you can preview the report; stage two to see real differences.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode:
      options["mode"] === "side-by-side" || options["mode"] === "difference"
        ? options["mode"]
        : "summary",
    dpi: Math.min(200, Math.max(48, numberOption(options["dpi"], 96))),
    includeUnchanged: booleanOption(options["includeUnchanged"], false),
    outputName: options["outputName"] ?? "comparison.pdf",
  }),
})
