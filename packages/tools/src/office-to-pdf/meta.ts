import { F, defineMeta } from "@liteutils/toolkit"

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
const PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

/**
 * The local Office converter reads the OOXML package and lays its text out
 * with the existing PDF stack. It is a reading copy, not a visual Office
 * renderer, and every page says that before the visitor chooses a file.
 */
export const meta = defineMeta({
  id: "office-to-pdf",
  kind: "job",
  icon: "file",
  fields: {
    pageSize: F.choice(
      "Page size",
      "a4",
      [
        ["a4", "A4"],
        ["letter", "US Letter"],
      ],
      { control: "segmented" },
    ),
    margin: F.number("Margin", 54, {
      min: 18,
      max: 120,
      step: 2,
      unit: "pt",
    }),
    fontSize: F.number("Body size", 11, {
      min: 6,
      max: 24,
      step: 1,
      unit: "pt",
    }),
    outputName: F.text("File name", "document.pdf", {
      hint: "The original Office file is never changed.",
    }),
  },
  accepts: {
    tokens: ["docx", "pptx"],
    mimes: [DOCX_MIME, PPTX_MIME],
    extensions: [".docx", ".pptx"],
    multiple: false,
    min: 1,
  },
  primaryAction: "Convert",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "docx-to-pdf",
      name: "Word to PDF",
      description:
        "Turn a Word .docx into a clean PDF by extracting its text and heading structure and laying it out locally.",
      category: "pdf",
      keywords: [
        "word to pdf",
        "docx to pdf",
        "convert word document",
        "docx pdf converter",
        "office to pdf",
      ],
      defaults: { outputName: "document.pdf" },
      copy: {
        example: "a report.docx with headings and lists → a paginated, selectable PDF reading copy",
        howTo: [
          "Drop a modern Word .docx file",
          "Choose the page size, margin and body size",
          "Convert, then download the PDF text layout",
        ],
        faq: [
          {
            q: "Will the PDF look exactly like the Word document?",
            a: "No. This is a basic local text layout, not a Word rendering engine. Paragraphs, headings and list text keep their order, but images, columns, table borders, text boxes, colours, headers, footers and exact fonts are not reproduced. Use Word or another full renderer when the visual design itself matters.",
          },
          {
            q: "Which parts of the document are read?",
            a: "The main body text in word/document.xml. Header and footer files, comments, tracked-change deletions, footnotes, embedded objects and images are not in that flow. Deleted text is not shown, but the surrounding layout may still reflect the edit.",
          },
          {
            q: "Can I convert an old .doc file?",
            a: "No. The older binary .doc and .ppt formats are not OOXML packages. Open the file in Word or PowerPoint and save it as .docx or .pptx first. Password-protected Office files are also not readable here.",
          },
        ],
      },
    },
    {
      slug: "pptx-to-pdf",
      name: "PowerPoint to PDF",
      description:
        "Turn a PowerPoint .pptx into a text-laid-out PDF with one page per slide and the slide order preserved.",
      category: "pdf",
      keywords: [
        "powerpoint to pdf",
        "pptx to pdf",
        "convert presentation",
        "slides to pdf",
        "pptx pdf converter",
      ],
      defaults: { outputName: "slides.pdf" },
      copy: {
        example: "a three-slide deck.pptx → a three-page PDF with each slide's title and text",
        howTo: [
          "Drop a modern PowerPoint .pptx file",
          "Set the page size and type size",
          "Convert, then download one PDF page per slide",
        ],
        faq: [
          {
            q: "Are the slides reproduced exactly?",
            a: "No. The converter reads the text frames and writes one PDF page per slide. Slide backgrounds, images, shapes, animations, charts, SmartArt, speaker notes and exact positions are not reproduced. It is a readable text copy for search, review or printing.",
          },
          {
            q: "How are slides ordered?",
            a: "By the numeric slide part name inside the package (slide1.xml, slide2.xml and so on), which is the presentation order. Hidden slides are included because the package still contains them; delete a hidden slide in PowerPoint when it must not appear.",
          },
          {
            q: "Why is a slide blank?",
            a: "A slide whose shapes contain no text produces only its slide heading. Text inside images, charts or grouped SmartArt is not visible to this reader. Keep the original deck when the graphics carry the meaning.",
          },
        ],
      },
    },
  ],
})
