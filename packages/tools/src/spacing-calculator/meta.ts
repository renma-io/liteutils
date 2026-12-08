import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "spacing-calculator",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "css",
  fields: {
    base: F.number("Base unit", 4, {
      min: 1,
      max: 64,
      step: 1,
      unit: "px",
      hint: "The smallest step; 4 px is a common starting point.",
    }),
    ratio: F.number("Ratio", 1.5, {
      min: 1.05,
      max: 3,
      step: 0.05,
      hint: "Each step multiplies by this factor. 1.5 is a noticeable but tidy jump.",
    }),
    steps: F.number("Steps", 8, {
      min: 3,
      max: 16,
      step: 1,
      hint: "How many tokens the scale contains.",
    }),
    root: F.number("rem base", 16, {
      min: 8,
      max: 32,
      step: 1,
      unit: "px",
      hint: "The root font size used for the rem column and CSS variables.",
    }),
  },
  presets: [
    {
      slug: "spacing-calculator",
      name: "Spacing Calculator",
      description:
        "Build a spacing scale from a base unit and ratio, with CSS variables and a px and rem table.",
      category: "design",
      keywords: [
        "spacing calculator",
        "spacing scale",
        "design tokens",
        "margin scale",
        "css spacing variables",
      ],
      copy: {
        example: "4 px base at 1.5× for 8 steps → 4, 6, 9, 13.5 … 102.5 px",
        howTo: [
          "Set the base unit, ratio and number of steps",
          "Check the px and rem table against your root size",
          "Copy the CSS custom properties into your tokens file",
        ],
        faq: [
          {
            q: "Should spacing use the same ratio as type?",
            a: "Not always. A tighter ratio such as 1.25 suits dense interfaces; 1.5 or 1.618 gives clearer separation between sections. Start from the page's smallest real gap, not from a round number.",
          },
          {
            q: "Why are the pixel values rounded?",
            a: "The table rounds pixels to two decimals so it stays readable. The CSS variables keep the exact rem fraction, and the browser rounds only at paint time.",
          },
          {
            q: "What is the rem base for?",
            a: "It converts each pixel step into rem. Change it when your project sets a root size other than the usual 16 px; the CSS variables follow that choice.",
          },
        ],
      },
    },
  ],
})
