import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "golden-ratio",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "text",
  fields: {
    value: F.number("Known measurement", 1000, { min: 0.01, step: 1 }),
    mode: F.choice(
      "What do you know?",
      "width",
      [
        ["width", "Long side"],
        ["height", "Short side"],
        ["split", "Total of both sides"],
      ],
      { control: "segmented" },
    ),
  },
  presets: [
    {
      slug: "golden-ratio",
      name: "Golden Ratio Calculator",
      description:
        "Find the matching short side, long side or split of a golden rectangle from one measurement.",
      category: "developer",
      keywords: [
        "golden ratio calculator",
        "golden rectangle",
        "phi calculator",
        "golden proportion",
        "1.618",
      ],
      copy: {
        example: "A 1000 px long side → a 618.03 px short side and a 1618.03 px total",
        howTo: [
          "Enter the side or total you already know",
          "Choose whether that number is the long side, the short side or the total",
          "Read the other two values and the ratio",
        ],
        faq: [
          {
            q: "Which way does the ratio go?",
            a: "The long side divided by the short side is φ, about 1.618. The short side is the long side divided by φ, not multiplied by it.",
          },
          {
            q: "Can I use a negative number?",
            a: "No. Lengths and totals must be positive. Zero and negative values return a notice rather than a meaningless rectangle.",
          },
          {
            q: "Is the diagram to scale?",
            a: "It is a fixed illustration of the golden rectangle, not a scale drawing of your measurement. The numeric values under it are the ones to use.",
          },
        ],
      },
    },
  ],
})
