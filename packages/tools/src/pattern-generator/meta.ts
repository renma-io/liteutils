import { F, defineMeta } from "@liteutils/toolkit"

const KIND_OPTIONS = [
  ["background", "Gradient background"],
  ["mesh", "Mesh gradient"],
  ["noise", "Noise texture"],
  ["pattern", "Geometric pattern"],
] as const
const SHAPE_OPTIONS = [
  ["dots", "Dots"],
  ["stripes", "Stripes"],
  ["grid", "Grid"],
] as const

export const meta = defineMeta({
  id: "pattern-generator",
  kind: "job",
  icon: "palette",
  fields: {
    kind: F.choice("Style", "background", KIND_OPTIONS, { control: "select" }),
    shape: F.choice("Pattern", "dots", SHAPE_OPTIONS, {
      visibleWhen: { field: "kind", is: ["pattern"] },
    }),
    width: F.number("Width", 1600, { min: 16, max: 4000, step: 1, unit: "px" }),
    height: F.number("Height", 1000, { min: 16, max: 4000, step: 1, unit: "px" }),
    color1: F.color("First color", "#F4F0E8"),
    color2: F.color("Second color", "#E8C9A8"),
    color3: F.color("Third color", "#C98262"),
    scale: F.number("Scale", 40, {
      min: 1,
      max: 100,
      step: 1,
      hint: "Changes the gradient radius, noise frequency or pattern cell size.",
    }),
    angle: F.number("Angle", 135, { min: 0, max: 360, step: 1, unit: "°" }),
    seed: F.number("Seed", 7, {
      min: 0,
      max: 999_999,
      step: 1,
      hint: "The same seed always draws the same texture.",
    }),
  },
  accepts: {
    tokens: [],
    mimes: [],
    extensions: [],
    multiple: false,
    min: 0,
    max: 0,
  },
  primaryAction: "Generate image",
  produces: { type: "files", tokens: ["image"], arity: "one" },
  presets: [
    {
      slug: "background-generator",
      name: "Background Generator",
      description:
        "Generate a soft angled gradient background with three colors, paper grain and a chosen seed.",
      category: "images",
      alsoIn: [],
      keywords: [
        "background generator",
        "gradient background",
        "wallpaper maker",
        "soft background",
      ],
      defaults: {
        kind: "background",
        width: 1600,
        height: 1000,
        color1: "#F4F0E8",
        color2: "#E8C9A8",
        color3: "#C98262",
        scale: 60,
        angle: 135,
        seed: 7,
      },
      locked: { kind: "background" },
      copy: {
        example: "1600 × 1000, 135° → a warm paper gradient PNG",
        howTo: [
          "Choose the size, three colors and an angle",
          "Adjust the scale and seed until the grain looks right",
          "Generate, then download the PNG",
        ],
        faq: [
          {
            q: "Is the grain random on every run?",
            a: "No. The seed drives the grain, so the same fields always produce the same PNG. Change the seed for a different texture.",
          },
          {
            q: "Can I use the image commercially?",
            a: "The texture is generated locally from your own fields; the tool adds no stock image or attribution requirement.",
          },
        ],
      },
    },
    {
      slug: "mesh-gradient-generator",
      name: "Mesh Gradient Generator",
      description:
        "Blend four seeded color blobs into a smooth mesh gradient background at any canvas size.",
      category: "images",
      alsoIn: [],
      keywords: ["mesh gradient", "gradient generator", "color blob background", "mesh background"],
      defaults: {
        kind: "mesh",
        width: 1600,
        height: 1000,
        color1: "#F4F0E8",
        color2: "#E06C5A",
        color3: "#2A7F78",
        scale: 55,
        angle: 0,
        seed: 11,
      },
      locked: { kind: "mesh" },
      copy: {
        example: "three warm colors at seed 11 → a soft mesh gradient",
        howTo: [
          "Pick three colors and a canvas size",
          "Adjust the scale to make the blobs tighter or softer",
          "Generate, then download the PNG",
        ],
        faq: [
          {
            q: "Why are there four blobs with three colors?",
            a: "The seeded positions use the three colors in rotation; four soft blobs give a more balanced mesh than three alone.",
          },
          {
            q: "Does the angle move the blobs?",
            a: "No. The mesh uses seeded positions; the angle field is shared with the other styles and does not affect this one.",
          },
        ],
      },
    },
    {
      slug: "noise-texture-generator",
      name: "Noise Texture Generator",
      description:
        "Create a deterministic colored noise texture for grain, clouds, displacement maps or backgrounds.",
      category: "images",
      alsoIn: [],
      keywords: ["noise texture", "grain texture", "procedural noise", "texture generator"],
      defaults: {
        kind: "noise",
        width: 1200,
        height: 1200,
        color1: "#211D17",
        color2: "#F4F0E8",
        color3: "#C98262",
        scale: 50,
        angle: 0,
        seed: 23,
      },
      locked: { kind: "noise" },
      copy: {
        example: "a 1200 × 1200 seed-23 texture → a soft colored grain PNG",
        howTo: [
          "Choose the canvas size and the three texture colors",
          "Set the scale for finer or broader noise",
          "Generate, then download the PNG",
        ],
        faq: [
          {
            q: "Is this tileable?",
            a: "The generated image is a single texture. The noise is deterministic but not wrapped at the edges, so a repeated tile may show seams.",
          },
          {
            q: "What does the third color do?",
            a: "The brightest noise peaks blend toward it, which adds a subtle color cast without flattening the grain.",
          },
        ],
      },
    },
    {
      slug: "pattern-generator",
      name: "Pattern Generator",
      description:
        "Generate a dots, stripes or grid pattern in three colors for backgrounds, swatches and mockups.",
      category: "images",
      alsoIn: [],
      keywords: ["pattern generator", "dot pattern", "stripe pattern", "grid background"],
      defaults: {
        kind: "pattern",
        shape: "dots",
        width: 1200,
        height: 800,
        color1: "#211D17",
        color2: "#F4F0E8",
        color3: "#C98262",
        scale: 40,
        angle: 0,
        seed: 7,
      },
      locked: { kind: "pattern", shape: "dots" },
      copy: {
        example: "1200 × 800 dots → a two-tone dot pattern PNG",
        howTo: [
          "Pick dots, stripes or a grid",
          "Set the colors, size and scale",
          "Generate, then download the PNG",
        ],
        faq: [
          {
            q: "Can I change the pattern shape?",
            a: "This preset starts on dots. Unlock the Shape control on the general pattern page, or use the same generator from a recipe with a different value.",
          },
          {
            q: "What does scale change?",
            a: "Scale changes the cell size: a larger scale makes dots, stripes and grid cells closer together.",
          },
        ],
      },
    },
  ],
})
