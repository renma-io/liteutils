import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ORDER = "1, 3, 2"
const DEFAULT_OUTPUT_NAME = "organized.pdf"

/**
 * Replaces the frozen `pdf-organizer` page. The legacy option ids, defaults,
 * output extension and copy stay the same, so a saved page-order recipe keeps
 * working through `legacyOptions`.
 */
export const meta = defineMeta({
  id: "pdf-organizer",
  kind: "workspace",
  icon: "list",
  fields: {
    order: F.text("Page order", DEFAULT_ORDER, {
      multiline: true,
      hint: "For recipes and stacks: page numbers in the order you want. Omit a page to delete it. Ranges such as 1-3 work too.",
      placeholder: "1, 3, 2, 4",
      advanced: true,
    }),
    outputName: F.text("Output name", DEFAULT_OUTPUT_NAME, {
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
  produces: { type: "files", tokens: ["pdf"], arity: "one" },
  presets: [
    {
      slug: "pdf-organizer",
      name: "Page Organizer",
      description: "Drag pages into a new order, delete extras, and export.",
      category: "pdf",
      keywords: [
        "reorder pdf pages",
        "organize pdf",
        "delete pdf pages",
        "page order",
        "rearrange pdf",
      ],
      defaults: { order: DEFAULT_ORDER, outputName: DEFAULT_OUTPUT_NAME },
      copy: {
        example: "1, 3, 2, 4 → 1, 2, 3, 4",
        howTo: [
          "Drop a PDF; every page appears as a thumbnail",
          "Drag pages into the order you want and delete any extras",
          "Export, then download the reorganized PDF",
        ],
        faq: [
          {
            q: "Can I undo a reorder?",
            a: "Yes, until you export.",
          },
          {
            q: "Are my PDF pages uploaded?",
            a: "No. The pages are read and copied in this tab; the file never leaves the device.",
          },
        ],
      },
    },
    {
      slug: "pdf-reorder",
      name: "Reorder Pages",
      description:
        "Drag PDF pages into a new order, then export a fresh copy with the new sequence.",
      category: "pdf",
      keywords: [
        "reorder pdf pages",
        "move pdf pages",
        "rearrange pdf",
        "change page order",
        "sort pdf pages",
      ],
      defaults: { order: "2, 1", outputName: "reordered.pdf" },
      copy: {
        example: "a three-page handout, move page 3 between 1 and 2 → 1, 3, 2",
        howTo: [
          "Drop a PDF; the pages appear as thumbnails in their original order",
          "Drag a thumbnail to its new place until the sequence reads correctly",
          "Export, then download the reordered PDF",
        ],
        faq: [
          {
            q: "Do I have to drag every page?",
            a: "No. Only the pages you move change place. The Reset order button restores the original sequence at any time before you export.",
          },
          {
            q: "Can I reorder pages in a recipe or stack?",
            a: "Yes. The page list field takes numbers and ranges, such as 2, 1, 3-5, and the batch uses it. The thumbnail grid is the interactive version of the same page copier.",
          },
          {
            q: "Does reordering change the page content?",
            a: "No. Every page is copied whole; only its position in the new document changes. The original PDF is never modified.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    order: options["order"] ?? DEFAULT_ORDER,
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
