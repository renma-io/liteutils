import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_COLUMNS = 4
const DEFAULT_CELL = 128

/**
 * A sprite sheet is a fixed-cell atlas: every frame gets the same square, so
 * the exported JSON can describe positions without per-frame geometry. The
 * JSON is a convenience block; the chain output remains the PNG.
 */
export const meta = defineMeta({
  id: "sprite-sheet",
  kind: "job",
  icon: "grid",
  fields: {
    columns: F.number("Columns", DEFAULT_COLUMNS, {
      min: 2,
      max: 16,
      step: 1,
      hint: "Frames fill left to right; rows follow from the image count.",
    }),
    cellSize: F.number("Cell size", DEFAULT_CELL, {
      min: 16,
      max: 1024,
      step: 1,
      unit: "px",
      hint: "Every frame is drawn inside one square cell.",
    }),
    padding: F.number("Padding", 0, {
      min: 0,
      max: 32,
      step: 1,
      unit: "px",
      hint: "Space around and between cells; 0 packs the sheet tight.",
    }),
    fit: F.choice(
      "Frame fit",
      "contain",
      [
        ["contain", "Contain"],
        ["cover", "Cover"],
      ],
      {
        control: "segmented",
        hint: "Contain keeps the whole frame; cover crops to fill the cell.",
      },
    ),
    background: F.color("Background", "transparent", {
      alpha: true,
      hint: "Transparent keeps a PNG alpha channel around the frames.",
    }),
    atlas: F.toggle("Include atlas JSON", true, {
      hint: "Adds a copyable JSON list of frame positions after the PNG.",
    }),
    outputName: F.text("Output name", "spritesheet.png"),
  },
  accepts: {
    tokens: ["image"],
    mimes: ["image/*"],
    extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".svg", ".bmp"],
    multiple: true,
    min: 1,
    max: 60,
  },
  sample: "image",
  primaryAction: "Pack sprite sheet",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "sprite-sheet-generator",
      name: "Sprite Sheet Generator",
      description:
        "Pack images into one sprite sheet with fixed cells, padding and an optional JSON atlas.",
      category: "images",
      alsoIn: ["developer", "design"],
      keywords: [
        "sprite sheet",
        "sprite sheet generator",
        "game sprites",
        "texture atlas",
        "frame atlas",
      ],
      copy: {
        example: "eight 64 px icons at 4 columns → a 4 × 2 sheet plus frame coordinates",
        howTo: [
          "Drop the frames in animation order",
          "Set the columns, cell size and padding",
          "Pack, then download the PNG and copy the atlas JSON if you need it",
        ],
        faq: [
          {
            q: "Is the atlas required?",
            a: "No. The PNG is the result; the JSON is a convenience block for a game engine or a CSS sprite layout. Turn the atlas switch off when you only need the image.",
          },
          {
            q: "Does it trim transparent edges?",
            a: "No. Every frame keeps its full cell, which makes animation frames align predictably. Crop or trim the source images first when a tighter sheet is more important than alignment.",
          },
          {
            q: "What about different frame sizes?",
            a: "Contain keeps each whole frame inside its square cell and Cover crops it to fill. Either way the cell size is fixed, so very different aspect ratios lose some empty space or some edges.",
          },
        ],
      },
    },
  ],
})
