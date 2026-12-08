import { F, defineMeta } from "@liteutils/toolkit"

/**
 * A multi-file page studio: every PDF contributes page cards, and the visible
 * order of those cards is the output order. That is genuinely interactive and
 * not a form over fields, so the page is a workspace and stays out of recipes
 * (`chain: false`). Click-placed text notes belong to PDF Editor.
 */
export const meta = defineMeta({
  id: "pdf-studio",
  kind: "workspace",
  icon: "layers",
  chain: false,
  fields: {
    outputName: F.text("Output name", "studio.pdf", {
      hint: "The original PDFs are never changed.",
    }),
  },
  accepts: {
    tokens: ["pdf"],
    mimes: ["application/pdf"],
    extensions: [".pdf"],
    multiple: true,
    min: 1,
    max: 20,
  },
  sample: "pdf",
  presets: [
    {
      slug: "pdf-studio",
      name: "PDF Studio",
      description:
        "Combine several PDFs, reorder, rotate, duplicate or delete pages, then export one document.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "pdf studio",
        "combine pdfs",
        "merge and reorder pdf",
        "pdf page workspace",
        "pdf page organizer",
      ],
      defaults: { outputName: "studio.pdf" },
      copy: {
        example: "three short PDFs → one document with their pages in the order shown",
        howTo: [
          "Drop one or more PDFs; every page appears as a card in file order",
          "Select a card to move, turn, duplicate or delete it, and add more PDFs when needed",
          "Export, then download the combined PDF",
        ],
        faq: [
          {
            q: "Does it merge the files in the order I add them?",
            a: "Yes. Pages start in file order, and the card order is exactly the output order. Move a card to change where its page lands in the combined document.",
          },
          {
            q: "Can I add notes or edit text here?",
            a: "No. Studio arranges whole pages and combines files. Use PDF Editor for click-placed notes, and the text or OCR tools when the words inside the pages need to change.",
          },
          {
            q: "Is there a file limit?",
            a: "The dropzone accepts up to twenty PDFs. Very large documents render fewer thumbnails, but every page still appears as a card and is included when you export.",
          },
        ],
      },
    },
  ],
})
