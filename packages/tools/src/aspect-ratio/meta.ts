import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "aspect-ratio",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "text",
  fields: {
    width: F.number("Width", 1920, {
      min: 1,
      max: 20_000,
      step: 1,
      unit: "px",
      hint: "The source width; decimals are accepted.",
    }),
    height: F.number("Height", 1080, {
      min: 1,
      max: 20_000,
      step: 1,
      unit: "px",
      hint: "The source height; decimals are accepted.",
    }),
    targetWidth: F.number("New width", 0, {
      min: 0,
      max: 20_000,
      step: 1,
      unit: "px",
      hint: "Optional. Enter a width to get the matching height; 0 skips the resize.",
    }),
  },
  presets: [
    {
      slug: "aspect-ratio",
      name: "Aspect Ratio Calculator",
      description:
        "Simplify an image or video aspect ratio and find the height that keeps the same shape.",
      category: "design",
      keywords: [
        "aspect ratio calculator",
        "simplify ratio",
        "16:9 calculator",
        "resize aspect ratio",
        "image ratio",
      ],
      copy: {
        example: "1920 × 1080 → 16:9; a new width of 1280 → 720 px high",
        howTo: [
          "Enter the source width and height",
          "Read the simplified ratio and orientation",
          "Enter a new width to get the matching height",
        ],
        faq: [
          {
            q: "What is the simplified ratio?",
            a: "Both sides are divided by their greatest common divisor. A 1920 × 1080 frame reduces to 16:9; a size that does not reduce to small integers stays as a decimal ratio such as 1.85:1.",
          },
          {
            q: "Does it round the new height?",
            a: "Yes. Pixel sizes are whole numbers, so the displayed height is rounded to the nearest pixel. The decimal ratio is kept separately for checks where exactness matters.",
          },
          {
            q: "What does orientation mean?",
            a: "Landscape is wider than tall, portrait is taller than wide, and square matches both sides. It is a reading aid, not a rotation control.",
          },
        ],
      },
    },
  ],
})
