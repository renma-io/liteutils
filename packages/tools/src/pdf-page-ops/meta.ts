import { F, defineMeta } from "@liteutils/toolkit"

const MODE_OPTIONS = [
  ["rotate", "Rotate"],
  ["reverse", "Reverse"],
  ["duplicate", "Duplicate"],
] as const

const ANGLE_OPTIONS = [
  ["90", "90° clockwise"],
  ["180", "180°"],
  ["270", "270° clockwise"],
] as const

const PLACEMENT_OPTIONS = [
  ["after", "Beside the original"],
  ["end", "At the end"],
] as const

/**
 * The three inventory page transforms that share a page copier and a one-PDF
 * output. Rotation and duplication take a page selection; reversal is the
 * whole document by definition. Each preset locks its mode, so a visitor never
 * sees a control the operation does not read.
 */
export const meta = defineMeta({
  id: "pdf-page-ops",
  kind: "job",
  icon: "rotate",
  fields: {
    mode: F.choice("Operation", "rotate", MODE_OPTIONS, {
      control: "select",
      hint: "Each preset opens one operation; the other fields stay hidden.",
    }),
    angle: F.choice("Turn", "90", ANGLE_OPTIONS, {
      control: "segmented",
      visibleWhen: { field: "mode", is: ["rotate"] },
      hint: "The turn is added to any rotation the page already has.",
    }),
    pages: F.text("Pages", "all", {
      visibleWhen: { field: "mode", is: ["rotate", "duplicate"] },
      hint: "Use all, 1-3, 5, or odd. Reversal always covers the whole document.",
    }),
    copies: F.number("Copies per page", 2, {
      min: 2,
      max: 10,
      step: 1,
      visibleWhen: { field: "mode", is: ["duplicate"] },
      hint: "Two copies means the original plus one repeat.",
    }),
    placement: F.choice("Place copies", "after", PLACEMENT_OPTIONS, {
      control: "segmented",
      visibleWhen: { field: "mode", is: ["duplicate"] },
      hint: "Beside the original keeps related pages together; at the end appends the run.",
    }),
    outputName: F.text("Output name", "", {
      placeholder: "Named after the input PDF",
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
  primaryAction: "Apply",
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-rotate",
      name: "Rotate Pages",
      description:
        "Rotate all or selected PDF pages by 90, 180 or 270 degrees and save a new copy.",
      category: "pdf",
      alsoIn: [],
      keywords: ["rotate pdf", "turn pdf pages", "pdf landscape", "rotate scanned pdf"],
      locked: { mode: "rotate" },
      defaults: { mode: "rotate", angle: "90", pages: "all" },
      copy: {
        example: "a sideways scan, pages 1-3, 90° → an upright three-page PDF",
        howTo: [
          "Drop the PDF you want to turn",
          "Pick 90, 180 or 270 degrees and the pages that need it",
          "Apply, then download the new PDF",
        ],
        faq: [
          {
            q: "Does rotating change the page size?",
            a: "No. The page keeps its dimensions and gets a rotation flag, which is how a PDF stores orientation. Reader apps then show it turned the way you asked.",
          },
          {
            q: "Can I rotate only one page?",
            a: "Yes. Enter that page number, or a list such as 1, 4-6. Leave the field as all to turn every page.",
          },
        ],
      },
    },
    {
      slug: "pdf-reverse",
      name: "Reverse Pages",
      description: "Put the last page first and the first page last in a new PDF.",
      category: "pdf",
      alsoIn: [],
      keywords: ["reverse pdf", "pdf backwards", "flip page order", "reverse page order"],
      locked: { mode: "reverse" },
      defaults: { mode: "reverse" },
      copy: {
        example: "a 12-page handout → page 12 first and page 1 last",
        howTo: [
          "Drop the PDF whose order you want to flip",
          "Leave the settings alone; reversal always covers every page",
          "Apply, then download the reversed PDF",
        ],
        faq: [
          {
            q: "Does it rotate the pages too?",
            a: "No. Only the order changes. Use Rotate Pages when the content itself is sideways.",
          },
          {
            q: "What happens to the last page?",
            a: "Every page is kept, so the page that was last becomes first and the old first page becomes last.",
          },
        ],
      },
    },
    {
      slug: "pdf-duplicate",
      name: "Duplicate Pages",
      description:
        "Repeat selected PDF pages two or more times, beside the original or at the end.",
      category: "pdf",
      alsoIn: [],
      keywords: ["duplicate pdf pages", "copy pdf pages", "repeat pages", "pdf page copies"],
      locked: { mode: "duplicate" },
      defaults: { mode: "duplicate", pages: "1", copies: 2, placement: "after" },
      copy: {
        example: "a 4-page form, duplicate page 4 twice → six pages with three copies of page 4",
        howTo: [
          "Drop the source PDF",
          "Enter the pages to repeat and how many copies each should have",
          "Choose beside the original or at the end, then download the new PDF",
        ],
        faq: [
          {
            q: "Does two copies mean two extra pages?",
            a: "No. Two copies means the original plus one repeat. Choose three for the original plus two repeats.",
          },
          {
            q: "Can I duplicate a range?",
            a: "Yes. Use the same page grammar as the other PDF tools: 1, 3-5, odd or all.",
          },
        ],
      },
    },
  ],
})
