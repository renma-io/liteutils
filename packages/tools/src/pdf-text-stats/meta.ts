import { F, defineMeta } from "@liteutils/toolkit"

/**
 * The missing sibling of the live PDF Word Counter. The counter answers with
 * statistics, so it cannot also answer with a document; this job turns the
 * same text layer into a script-free HTML fragment that recipes can pass on.
 */
export const meta = defineMeta({
  id: "pdf-text-stats",
  kind: "job",
  icon: "code",
  fields: {
    pages: F.text("Pages", "all", {
      hint: "Use all, 1-3, 5, or odd. Only those pages become sections.",
    }),
    layout: F.choice(
      "Text layout",
      "paragraphs",
      [
        ["paragraphs", "Paragraphs"],
        ["lines", "One line per row"],
      ],
      {
        control: "segmented",
        hint: "The PDF text layer has no headings, so this is the only structure.",
      },
    ),
    headings: F.toggle("Page headings", true, {
      hint: "Add a heading before each page section.",
    }),
    includeEmpty: F.toggle("Keep pages with no text", false, {
      hint: "A scanned page has no text layer; keeping it leaves an empty section.",
    }),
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
  primaryAction: "Convert to HTML",
  produces: { type: "text", format: "html" },
  presets: [
    {
      slug: "pdf-to-html",
      name: "PDF to HTML",
      description:
        "Turn a PDF text layer into a clean, script-free HTML document with one section per page.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf to html",
        "convert pdf to html",
        "pdf text to web page",
        "pdf html export",
        "pdf webpage",
      ],
      copy: {
        example: "report.pdf, pages 1-2 → one HTML file with a Page 1 and Page 2 section",
        howTo: [
          "Drop one PDF with a text layer",
          "Choose paragraphs or one line per row, and whether pages get headings",
          "Copy the HTML preview or download the .html fragment",
        ],
        faq: [
          {
            q: "Does this keep the original layout, columns or fonts?",
            a: "No. The PDF text layer reports words, not a visual tree, so the result is a readable HTML document: one section per page and paragraphs or lines inside it. Rebuild complex layout by hand after the text is out.",
          },
          {
            q: "Why is my scanned PDF empty?",
            a: "A scan is an image without a text layer. This page does not run OCR, so there is nothing to convert until the PDF has been OCR'd.",
          },
          {
            q: "Is the HTML safe to paste into a page?",
            a: "Yes. Every extracted character is escaped, and the output contains no scripts, styles, images, links or event handlers. It is a plain article fragment, not a copy of the source PDF.",
          },
        ],
      },
    },
  ],
})
