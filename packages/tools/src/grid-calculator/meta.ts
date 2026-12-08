import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "grid-calculator",
  kind: "compute",
  layout: "form",
  icon: "grid",
  output: "text",
  fields: {
    size: F.number("Size", 100, { min: 0, max: 1_000_000, step: 1, unit: "px" }),
    grid: F.number("Grid step", 8, { min: 1, max: 256, step: 1, unit: "px" }),
    rounding: F.choice(
      "Round",
      "nearest",
      [
        ["nearest", "Nearest"],
        ["down", "Down"],
        ["up", "Up"],
      ],
      { control: "segmented" },
    ),
  },
  presets: [
    {
      slug: "grid-calculator",
      name: "8px Grid Calculator",
      description:
        "Snap a size to the nearest 8-pixel grid multiple, or round down or up and see the adjustment.",
      category: "developer",
      keywords: ["8px grid", "grid calculator", "pixel grid", "spacing scale", "snap to grid"],
      copy: {
        example: "100 px on an 8 px grid → 104 px, or 96 px when rounding down",
        howTo: [
          "Enter the size you have and the grid step, usually 8 px",
          "Choose nearest, down or up",
          "Read the snapped size, the adjustment and the nearby grid steps",
        ],
        faq: [
          {
            q: "Why does nearest round 100 to 104 rather than 96?",
            a: "100 ÷ 8 is 12.5, exactly halfway. The calculator rounds halves up, so 12.5 becomes 13 steps and 104 px. Round down if you want the smaller value.",
          },
          {
            q: "Does it change my design file?",
            a: "No. It is a calculator. Copy the pixel value into your layout tool or CSS; nothing on the page is edited.",
          },
          {
            q: "Can I use a grid other than 8?",
            a: "Yes. The Grid step field accepts any positive whole number of pixels, including 4, 6, 10 or 12.",
          },
        ],
      },
    },
  ],
})
