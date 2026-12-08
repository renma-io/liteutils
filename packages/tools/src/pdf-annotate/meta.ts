import { F, defineMeta } from "@liteutils/toolkit"

const NOTE_POSITIONS = [
  ["top-left", "Top left"],
  ["top-center", "Top centre"],
  ["top-right", "Top right"],
  ["middle-left", "Middle left"],
  ["center", "Centre"],
  ["middle-right", "Middle right"],
  ["bottom-left", "Bottom left"],
  ["bottom-center", "Bottom centre"],
  ["bottom-right", "Bottom right"],
] as const

/**
 * The inventory calls this a workspace, but the note is entirely described by
 * fields: its text, one of nine positions, the pages and the style. That is a
 * batch transform, so the page is a job and can be a recipe step or stacked.
 * Freehand drawing would need a live pointer surface and belongs in the PDF
 * Editor workspace instead.
 */
export const meta = defineMeta({
  id: "pdf-annotate",
  kind: "job",
  icon: "pen",
  fields: {
    text: F.text("Note", "Reviewed", {
      multiline: true,
      hint: "Plain Latin text works with the built-in PDF font. Long notes wrap to the page margin.",
    }),
    position: F.choice("Position", "bottom-right", NOTE_POSITIONS, {
      control: "select",
      hint: "Where the note sits on every selected page.",
    }),
    pages: F.text("Pages", "all", {
      hint: "Use all, 1-3, 5, or odd. Only those pages get the note.",
    }),
    fontSize: F.number("Text size", 18, {
      min: 6,
      max: 72,
      step: 1,
      unit: "pt",
    }),
    color: F.color("Ink", "#B42318", {
      hint: "Used for the text and the light note box.",
    }),
    background: F.toggle("Light box behind the note", true, {
      hint: "A translucent box keeps the note readable over a busy page.",
    }),
    outputName: F.text("Output name", "annotated.pdf", {
      hint: "The original PDF is never changed.",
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
  primaryAction: "Add note",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-annotate",
      name: "PDF Annotator",
      description:
        "Stamp a wrapped text note on selected PDF pages, at a corner or the centre, and save a copy.",
      category: "pdf",
      alsoIn: [],
      keywords: [
        "annotate pdf",
        "add note to pdf",
        "pdf text note",
        "stamp note on pdf",
        "pdf comment",
      ],
      defaults: {
        text: "Reviewed",
        position: "bottom-right",
        pages: "all",
        fontSize: 18,
        color: "#B42318",
        background: true,
        outputName: "annotated.pdf",
      },
      copy: {
        example: 'a three-page report, note "Reviewed" at bottom right → three marked pages',
        howTo: [
          "Drop the PDF you want to mark",
          "Type the note, pick a position and choose which pages should receive it",
          "Add note, then download the new PDF",
        ],
        faq: [
          {
            q: "Can I draw or highlight by hand?",
            a: "Not on this page. It places a text note at one of nine fixed positions so a recipe can repeat the same mark across a whole document. Use PDF Editor when you need to click an exact spot or move a note around.",
          },
          {
            q: "Is this a PDF comment that another reader can hide?",
            a: "No. The note is drawn into the page content of the new PDF, so it appears in every reader and in print. The original file is untouched.",
          },
          {
            q: "Why did my note text fail?",
            a: "The built-in Helvetica font covers Latin text and common punctuation, not emoji or every script. Replace the unsupported characters with plain text and try again.",
          },
        ],
      },
    },
  ],
})
