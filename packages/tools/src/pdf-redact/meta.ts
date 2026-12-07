import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_SEARCH = "Account number"
const DEFAULT_DPI = 150
const DEFAULT_PADDING = 2
const DEFAULT_OUTPUT_NAME = "redacted.pdf"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/**
 * Replaces the frozen Blackout page as a workspace. Every option id and default
 * is the old form's, and matched pages are still flattened so the removed words
 * are no longer selectable text.
 */
export const meta = defineMeta({
  id: "pdf-redact",
  kind: "workspace",
  icon: "eye-off",
  fields: {
    search: F.text("Text to remove", DEFAULT_SEARCH, {
      placeholder: DEFAULT_SEARCH,
      hint: "Matching pages are flattened after the boxes are burned in.",
    }),
    matchCase: F.toggle("Match case", false),
    wholeWord: F.toggle("Whole words only", false),
    pages: F.text("Pages", "all", {
      hint: "Use all, 1-3, 5, or odd. Only these pages are searched.",
    }),
    dpi: F.number("Render resolution", DEFAULT_DPI, {
      min: 72,
      max: 400,
      step: 1,
      unit: "DPI",
      hint: "300 keeps small print crisp; 150 is faster.",
    }),
    padding: F.number("Box padding", DEFAULT_PADDING, {
      min: 0,
      max: 24,
      step: 0.5,
      unit: "pt",
    }),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: false,
    min: 1,
    max: 1,
  },
  sample: "pdf",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-redact",
      name: "Redact PDF (secure)",
      description: "Permanently remove text instead of drawing a box over it.",
      category: "pdf",
      keywords: [
        "redact pdf",
        "remove pdf text",
        "black out pdf",
        "flatten redaction",
        "hide pdf text",
      ],
      defaults: {
        search: DEFAULT_SEARCH,
        matchCase: false,
        wholeWord: false,
        pages: "all",
        dpi: DEFAULT_DPI,
        padding: DEFAULT_PADDING,
        outputName: DEFAULT_OUTPUT_NAME,
      },
      copy: {
        example: 'invoice.pdf, search "account number" → redacted.pdf',
        howTo: [
          "Drop a PDF and type the text to remove",
          "Find the matches on the page preview, then adjust match case or whole words",
          "Export; matching pages are flattened and the words are gone",
        ],
        faq: [
          {
            q: "Is the hidden text really gone?",
            a: "Yes. The page is flattened after redaction.",
          },
          {
            q: "What if the PDF is a scan?",
            a: "Redaction needs selectable text. An image-only scan needs OCR before its words can be found.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    search: options["search"] ?? DEFAULT_SEARCH,
    matchCase: booleanOption(options["matchCase"], false),
    wholeWord: booleanOption(options["wholeWord"], false),
    pages: options["pages"] ?? "all",
    dpi: clamp(numberOption(options["dpi"], DEFAULT_DPI), 72, 400),
    padding: clamp(numberOption(options["padding"], DEFAULT_PADDING), 0, 24),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
