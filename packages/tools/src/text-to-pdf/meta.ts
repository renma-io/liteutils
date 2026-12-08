import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_TITLE = "Local document"
const DEFAULT_OUTPUT = "document.pdf"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

const isSource = (value: string | undefined): value is "text" | "markdown" | "html" =>
  value === "text" || value === "markdown" || value === "html"

const isPageSize = (value: string | undefined): value is "a4" | "letter" =>
  value === "a4" || value === "letter"

/**
 * The text, Markdown and HTML pages share one plain-text PDF layout. The source
 * selector is locked per preset; the preview and the download use the same
 * parsed document. No HTML engine or CSS renderer is involved.
 */
export const meta = defineMeta({
  id: "text-to-pdf",
  kind: "compute",
  layout: "split-text",
  icon: "file",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    source: F.choice(
      "Source",
      "text",
      [
        ["text", "Plain text"],
        ["markdown", "Markdown"],
        ["html", "HTML"],
      ],
      { control: "select" },
    ),
    text: F.text("Document", "Liteutils turns plain text into a tidy PDF.", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".markdown", ".html", ".htm"],
      placeholder: "Paste text, Markdown or an HTML snippet, or drop a text file",
    }),
    title: F.text("PDF title", DEFAULT_TITLE, {
      hint: "Used as the document title in the PDF metadata; it is not printed as a heading.",
    }),
    pageSize: F.choice(
      "Page size",
      "a4",
      [
        ["a4", "A4"],
        ["letter", "US Letter"],
      ],
      { control: "segmented" },
    ),
    fontSize: F.number("Body size", 11, {
      min: 6,
      max: 24,
      step: 1,
      unit: "pt",
      hint: "Headings and code scale from this size.",
    }),
    margin: F.number("Margin", 48, {
      min: 12,
      max: 120,
      step: 4,
      unit: "pt",
    }),
    pageNumbers: F.toggle("Page numbers", true),
    outputName: F.text("File name", DEFAULT_OUTPUT, {
      hint: "The original text is never changed.",
    }),
  },
  presets: [
    {
      slug: "html-to-pdf",
      name: "HTML to PDF",
      description:
        "Turn an HTML snippet into a clean text-laid-out PDF with headings, lists and paragraphs.",
      category: "pdf",
      alsoIn: ["developer"],
      keywords: ["html to pdf", "html pdf converter", "convert html", "web page to pdf"],
      locked: { source: "html" },
      defaults: {
        text: "<h1>Local document</h1><p>Everything stays in this tab.</p><ul><li>First point</li><li>Second point</li></ul>",
        title: "HTML document",
      },
      copy: {
        example: "<h1>Report</h1><p>One paragraph.</p> → a one-page PDF",
        howTo: [
          "Paste an HTML snippet or drop an .html file",
          "Set the page size, body size and margin",
          "Preview the text, then download the PDF",
        ],
        faq: [
          {
            q: "Does it render CSS?",
            a: "No. This page extracts the visible headings, paragraphs and list items and lays them out as a clean text PDF. Stylesheets, scripts and layout boxes are intentionally ignored; use a browser's print dialog when the visual design itself matters.",
          },
          {
            q: "Why did some characters become question marks?",
            a: "The built-in PDF fonts use the WinAnsi character set. Curly quotes, dashes and common symbols are mapped automatically; characters outside that set, such as emoji, are replaced so the download still opens everywhere.",
          },
        ],
      },
    },
    {
      slug: "markdown-to-pdf",
      name: "Markdown to PDF",
      description:
        "Convert Markdown headings, lists and paragraphs into a tidy PDF with the text still selectable.",
      category: "pdf",
      alsoIn: ["text"],
      keywords: ["markdown to pdf", "md to pdf", "convert markdown", "markdown pdf"],
      locked: { source: "markdown" },
      defaults: {
        text: "# Local document\n\nEverything stays in this tab.\n\n- First point\n- Second point\n\nMade with plain Markdown.",
        title: "Markdown document",
      },
      copy: {
        example: "# Notes\\n\\n- one\\n- two → a one-page PDF",
        howTo: [
          "Paste Markdown or drop a .md file",
          "Choose the page size and typography",
          "Preview the parsed text, then download the PDF",
        ],
        faq: [
          {
            q: "Which Markdown features are supported?",
            a: "Headings, paragraphs, unordered and ordered lists, block quotes, fenced code blocks and inline emphasis and links. Tables are kept as their source lines; this is a text layout, not a full Markdown renderer.",
          },
          {
            q: "Can I copy text out of the PDF?",
            a: "Yes. The PDF uses embedded standard fonts and real text operators, so selection and search work in every common reader.",
          },
        ],
      },
    },
    {
      slug: "text-to-pdf",
      name: "Text to PDF",
      description:
        "Wrap plain text into a clean PDF with a chosen page size, margin and page numbers.",
      category: "pdf",
      alsoIn: ["text"],
      keywords: ["text to pdf", "txt to pdf", "plain text pdf", "convert text"],
      locked: { source: "text" },
      defaults: {
        text: "Liteutils turns plain text into a tidy PDF.\n\nEverything runs in this tab, and the text stays selectable.",
        title: "Text document",
      },
      copy: {
        example: "A pasted note or .txt file → a paged, numbered PDF",
        howTo: [
          "Paste the text or drop a .txt file",
          "Set the page size, body size and margin",
          "Download the PDF; the original text is untouched",
        ],
        faq: [
          {
            q: "How are long lines handled?",
            a: "Lines wrap at word boundaries to the printable width. A word longer than a line is split by character so it cannot run off the page.",
          },
          {
            q: "Where does the PDF go?",
            a: "It is built in this tab and downloaded to your device. Nothing is uploaded, and the text is never stored on a server.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    source: isSource(options["source"]) ? options["source"] : "text",
    text: options["text"] ?? "",
    title: options["title"] ?? DEFAULT_TITLE,
    pageSize: isPageSize(options["pageSize"]) ? options["pageSize"] : "a4",
    fontSize: Math.min(24, Math.max(6, Math.round(numberOption(options["fontSize"], 11)))),
    margin: Math.min(120, Math.max(12, Math.round(numberOption(options["margin"], 48)))),
    pageNumbers: booleanOption(options["pageNumbers"], true),
    outputName: options["outputName"] ?? DEFAULT_OUTPUT,
  }),
})
