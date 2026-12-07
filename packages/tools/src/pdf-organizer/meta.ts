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
  ],
  legacyOptions: (options, _legacySlug) => ({
    order: options["order"] ?? DEFAULT_ORDER,
    outputName: options["outputName"] ?? DEFAULT_OUTPUT_NAME,
  }),
})
