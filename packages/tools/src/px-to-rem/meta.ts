import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "px-to-rem",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "text",
  fields: {
    value: F.number("Value", 16, { min: 0, step: 0.01 }),
    unit: F.choice("Unit", "px", [
      ["px", "Pixels"],
      ["rem", "Rem"],
      ["em", "Em"],
    ]),
    root: F.number("Root size", 16, { min: 1, max: 256, step: 1, unit: "px" }),
    parent: F.number("Parent size", 16, { min: 1, max: 256, step: 1, unit: "px" }),
  },
  presets: [
    {
      slug: "px-to-rem",
      name: "Pixel to Rem Converter",
      description:
        "Convert pixels, rem and em against a custom root or parent size, with points and copy-ready CSS.",
      category: "developer",
      keywords: ["px to rem", "rem to px", "em converter", "css units", "root font size"],
      legacySlugs: [],
      copy: {
        example: "16 px at a 16 px root → 1 rem",
        howTo: [
          "Enter the value and choose whether it is px, rem or em",
          "Set the root size, and the parent size for em",
          "Read every equivalent and copy the CSS snippet",
        ],
        faq: [
          {
            q: "What is the difference between rem and em?",
            a: "A rem is relative to the root font size. An em is relative to the parent element's font size, so the same value can resolve differently deeper in the page.",
          },
          {
            q: "Why does the point value look smaller?",
            a: "One CSS pixel is 1/96 inch and one point is 1/72 inch, so 16 px is 12 pt at the usual 96 dpi reference.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    value: numberOption(options["value"] ?? options["size"] ?? options["amount"], 16),
    unit:
      (options["unit"] ?? "px").toLowerCase() === "rem"
        ? "rem"
        : (options["unit"] ?? "px").toLowerCase() === "em"
          ? "em"
          : "px",
    root: numberOption(options["root"] ?? options["rootSize"], 16),
    parent: numberOption(options["parent"] ?? options["parentSize"], 16),
  }),
})
