import { F, defineMeta } from "@liteutils/toolkit"

/**
 * A genuine editor: page cards are moved, turned, duplicated and deleted by
 * hand, and a click on the page preview places a note. None of that state can
 * be expressed by fields, and there is no one-shot output contract, so the
 * page is a workspace and stays out of recipes (`chain: false`).
 *
 * Editing several PDFs at once belongs to PDF Studio; this page is the
 * single-document note-and-page editor.
 */
export const meta = defineMeta({
  id: "pdf-editor",
  kind: "workspace",
  icon: "pen",
  chain: false,
  fields: {
    outputName: F.text("Output name", "edited.pdf", {
      hint: "The original PDF is never changed.",
    }),
    noteText: F.text("Note text", "Reviewed", {
      hint: "Typed into the note when you click the page preview.",
    }),
    noteSize: F.number("Note size", 14, {
      min: 8,
      max: 48,
      step: 1,
      unit: "pt",
    }),
    noteColor: F.color("Note ink", "#B42318"),
    noteBackground: F.toggle("Light box behind notes", true),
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
  presets: [
    {
      slug: "pdf-editor",
      name: "PDF Editor",
      description:
        "Click a page to place a text note, reorder, rotate or duplicate pages, then export a new PDF.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf editor",
        "edit pdf pages",
        "add note to pdf",
        "reorder pdf",
        "rotate pdf pages",
      ],
      defaults: {
        outputName: "edited.pdf",
        noteText: "Reviewed",
        noteSize: 14,
        noteColor: "#B42318",
        noteBackground: true,
      },
      copy: {
        example: "sample.pdf, rotate page 2, click to add two notes → edited.pdf",
        howTo: [
          "Drop one PDF; every page appears as a card and the first page opens in the editor",
          "Select a card to move, turn, duplicate or delete it, and click the preview to place a note",
          "Export, then download the edited PDF",
        ],
        faq: [
          {
            q: "Can I change the existing text in the PDF?",
            a: "No. The editor adds notes on top, turns pages and changes their order. Rewriting text inside a PDF needs its original font and layout; use the PDF to Text tool when you need the words out.",
          },
          {
            q: "Are the notes real PDF comments?",
            a: "No. They are drawn into the page content of the exported file, so they show up in every reader and in print. The notes stay editable only in this tab, before you export.",
          },
          {
            q: "Does it work on a scanned PDF?",
            a: "Yes. Pages are shown as images, so a scan can be turned, reordered and annotated. The editor is not OCR, so it cannot read or search the scanned words.",
          },
        ],
      },
    },
  ],
})
