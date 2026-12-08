import { F, defineMeta } from "@liteutils/toolkit"

const SEPARATOR_OPTIONS = [
  ["blank", "Blank line"],
  ["form-feed", "Form feed"],
  ["page-label", "Page labels"],
  ["none", "None"],
] as const

/**
 * PDF to Text reads the text layer with pdf.js and writes plain text. The page
 * separator is the only structure the format can carry, so it is explicit
 * rather than guessed from the PDF's visual layout.
 */
export const meta = defineMeta({
  id: "pdf-to-text",
  kind: "job",
  icon: "text",
  fields: {
    pages: F.text("Pages", "all", {
      hint: "Use all, 1-3, 5, or odd. Only those pages are extracted.",
    }),
    separator: F.choice("Between pages", "blank", SEPARATOR_OPTIONS, {
      control: "select",
      hint: "A blank line reads well; a form feed is the traditional page break for plain text.",
    }),
    trim: F.toggle("Trim page edges", true, {
      hint: "Remove leading and trailing whitespace from each page before joining.",
    }),
    outputName: F.text("Download name", "document.txt", {
      hint: "The text is also copied from the result; the name is used by Download.",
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
  primaryAction: "Extract text",
  produces: { type: "text", format: "text" },
  presets: [
    {
      slug: "pdf-to-text",
      name: "PDF to Text",
      description:
        "Extract the text layer of a PDF into plain text, with the page separator you choose.",
      category: "pdf",
      alsoIn: ["text"],
      keywords: [
        "pdf to text",
        "extract pdf text",
        "pdf text converter",
        "copy text from pdf",
        "pdf plain text",
      ],
      copy: {
        example: "a three-page report → one .txt file with two blank lines between pages",
        howTo: [
          "Drop one PDF with a text layer",
          "Choose which pages and how pages should be separated",
          "Copy the text or download the .txt file",
        ],
        faq: [
          {
            q: "Why is my scanned PDF empty?",
            a: "A scan is an image without a text layer. This page does not run OCR; OCR the PDF first, then extract the text.",
          },
          {
            q: "Does it keep the columns and line breaks?",
            a: "Only loosely. pdf.js reports text in reading order and emits line endings where the PDF marks them, but multi-column pages, tables and sidebars can interleave. The output is plain text, not a visual reconstruction.",
          },
          {
            q: "Which separator should I use?",
            a: "A blank line is easiest to read. A form feed is understood by many text editors and printers as a page break. Page labels add a visible heading, which is useful when you need to cite a page.",
          },
        ],
      },
    },
  ],
})
