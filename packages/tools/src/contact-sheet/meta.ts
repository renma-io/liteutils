import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLUMNS = 4
const DEFAULT_CELL = 240
const DEFAULT_GAP = 12
const DEFAULT_PADDING = 24

/**
 * One image job serves the Contact Sheet row. Every cell is square and the
 * image is cropped to fill it, so a mixed folder still reads as one grid. The
 * labels and title are drawn from the file names, never from uploaded text.
 */
export const meta = defineMeta({
  id: "contact-sheet",
  kind: "job",
  icon: "grid",
  fields: {
    columns: F.number("Columns", DEFAULT_COLUMNS, {
      min: 2,
      max: 8,
      step: 1,
      hint: "The row count follows from the number of images.",
    }),
    cellSize: F.number("Cell size", DEFAULT_CELL, {
      min: 80,
      max: 800,
      step: 10,
      unit: "px",
      hint: "Each square cell; the sheet grows with the image count.",
    }),
    gap: F.number("Gap", DEFAULT_GAP, {
      min: 0,
      max: 64,
      step: 1,
      unit: "px",
      hint: "Space between cells and between rows.",
    }),
    padding: F.number("Outer margin", DEFAULT_PADDING, {
      min: 0,
      max: 96,
      step: 1,
      unit: "px",
    }),
    labels: F.toggle("File labels", true, {
      hint: "Print each file name under its cell.",
    }),
    title: F.text("Sheet title", "Contact Sheet", {
      hint: "Leave blank for a grid with no title band.",
    }),
    background: F.color("Background", "#F4F0E8"),
    outputName: F.text("Output name", "contact-sheet.png"),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: true,
    min: 1,
    max: 40,
  },
  sample: "image",
  primaryAction: "Make sheet",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "contact-sheet",
      name: "Contact Sheet",
      description:
        "Lay many images into one labelled grid sheet with a title, gaps and a chosen cell size.",
      category: "images",
      alsoIn: ["files"],
      keywords: [
        "contact sheet",
        "image grid",
        "photo contact sheet",
        "thumbnail sheet",
        "photo index",
      ],
      copy: {
        example: "24 product photos → one 4-column sheet with file names under each cell",
        howTo: [
          "Drop the images you want on the sheet",
          "Set the columns, cell size, gap and title",
          "Make the sheet, then download the PNG",
        ],
        faq: [
          {
            q: "Are the images cropped?",
            a: "Yes. Each square cell is filled by cropping the longer side, so the grid stays even. Use Image Combiner when every pixel must survive.",
          },
          {
            q: "How many images fit?",
            a: "One run takes up to 40 images. The canvas guard stops a sheet above 12,000 px on a side, so reduce the cell size or split a large folder into two runs.",
          },
          {
            q: "What order do the cells follow?",
            a: "The staged order, left to right and top to bottom, is the output order. Reorder the files before you run when the sequence matters.",
          },
        ],
      },
    },
  ],
})
