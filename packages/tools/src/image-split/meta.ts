import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLUMNS = 3
const DEFAULT_ROWS = 3

/**
 * The splitter uses an exact integer grid: the column and row boundaries are
 * rounded once, every pixel belongs to exactly one tile, and the pieces tile
 * back into the full image.
 */
export const meta = defineMeta({
  id: "image-split",
  kind: "job",
  icon: "split",
  fields: {
    columns: F.number("Columns", DEFAULT_COLUMNS, {
      min: 1,
      max: 8,
      step: 1,
      hint: "Vertical slices, left to right.",
    }),
    rows: F.number("Rows", DEFAULT_ROWS, {
      min: 1,
      max: 8,
      step: 1,
      hint: "Horizontal slices, top to bottom.",
    }),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: false,
    min: 1,
  },
  sample: "image",
  primaryAction: "Split image",
  produces: { type: "files", tokens: ["image"], arity: "many" },
  presets: [
    {
      slug: "image-split",
      name: "Image Splitter",
      description:
        "Split an image into a grid of tiles and download every piece as a separate PNG.",
      category: "images",
      keywords: [
        "image splitter",
        "split image",
        "image tiles",
        "cut image into grid",
        "image grid",
      ],
      copy: {
        example: "a 640 × 420 photo split 3 × 3 → nine PNG tiles, 214 × 140 px each",
        howTo: [
          "Drop the image you want to split",
          "Choose the number of columns and rows",
          "Split, then download each tile or save them all to the Desk",
        ],
        faq: [
          {
            q: "Are the tiles the same size?",
            a: "Mostly. The boundaries are rounded to whole pixels, so a size that does not divide evenly leaves the last row or column one pixel larger. No pixel is lost or duplicated.",
          },
          {
            q: "Why is there a limit?",
            a: "One run makes at most 64 tiles. Splitting a poster into a 20 × 20 grid is better done in an image editor; this page is tuned for contact grids and social crops.",
          },
        ],
      },
    },
  ],
})
