import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "viewport-calculator",
  kind: "compute",
  layout: "form",
  icon: "resize",
  output: "text",
  fields: {
    mode: F.choice(
      "Convert",
      "pixels",
      [
        ["pixels", "Pixels → units"],
        ["units", "Units → pixels"],
      ],
      { control: "segmented" },
    ),
    width: F.number("Viewport width", 1440, { min: 1, max: 20_000, step: 1, unit: "px" }),
    height: F.number("Viewport height", 900, { min: 1, max: 20_000, step: 1, unit: "px" }),
    rootFontSize: F.number("Root font size", 16, { min: 1, max: 64, step: 1, unit: "px" }),
    pixels: F.number("Pixel value", 320, {
      min: 0,
      max: 100_000,
      step: 1,
      unit: "px",
      visibleWhen: { field: "mode", is: ["pixels"] },
    }),
    amount: F.number("Unit value", 10, {
      min: 0,
      max: 10_000,
      step: 0.1,
      visibleWhen: { field: "mode", is: ["units"] },
    }),
    unit: F.choice(
      "Unit",
      "vw",
      [
        ["vw", "vw · viewport width"],
        ["vh", "vh · viewport height"],
        ["vmin", "vmin · smaller side"],
        ["vmax", "vmax · larger side"],
        ["rem", "rem · root font size"],
      ],
      { control: "select", visibleWhen: { field: "mode", is: ["units"] } },
    ),
  },
  presets: [
    {
      slug: "viewport-calculator",
      name: "Viewport Unit Calculator",
      description:
        "Convert between pixels, vw, vh, vmin, vmax and rem for a viewport size you choose.",
      category: "developer",
      keywords: ["viewport units", "vw to px", "vh calculator", "rem converter", "vmin vmax"],
      copy: {
        example: "320 px at 1440 × 900 → 22.22vw, 35.56vh and 20rem with a 16 px root",
        howTo: [
          "Enter the viewport width and height you are designing for",
          "Choose pixels to units or units to pixels",
          "Read the value in every unit, plus the pixels for one unit",
        ],
        faq: [
          {
            q: "Is 1vw always the same number of pixels?",
            a: "No. A viewport unit is a percentage of the browser's viewport, so it changes with the window, device rotation and the visible browser chrome. The calculator uses the size you enter.",
          },
          {
            q: "How is rem different from em?",
            a: "A rem is the root font size you enter here. An em is the font size of the element in context, which can be different, so this page does not pretend to calculate it.",
          },
          {
            q: "Which size should I use for a mobile layout?",
            a: "Use the layout viewport rather than the physical screen. The Browser Info page can show this tab's current viewport if you need a real reading.",
          },
        ],
      },
    },
  ],
})
