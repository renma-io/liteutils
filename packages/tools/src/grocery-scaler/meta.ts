import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = ["2 onions", "500g mince", "1 tin tomatoes", "2 tbsp olive oil"].join("\n")

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "grocery-scaler",
  kind: "compute",
  layout: "split-text",
  icon: "list",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Shopping list", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One item per line, such as 500g mince",
    }),
    factor: F.number("Scale factor", 2, {
      min: 0.1,
      step: 0.1,
    }),
  },
  presets: [
    {
      slug: "grocery-scaler",
      name: "Grocery Scaler",
      description:
        "Scale a shopping list by any factor, keeping units and line breaks, with every quantity multiplied in place.",
      category: "kitchen",
      keywords: [
        "grocery scaler",
        "shopping list multiplier",
        "scale a recipe list",
        "double ingredients",
        "quantity multiplier",
      ],
      legacySlugs: [],
      copy: {
        example: "2 onions at ×2 → 4 onions",
        howTo: [
          "Paste the shopping list, one item per line",
          "Set the factor, such as 2 for double",
          "Copy the scaled list and round up to pack sizes",
        ],
        faq: [
          {
            q: "Does it change the units?",
            a: "No. It multiplies each number and leaves the text and units alone, so 500g becomes 1000g rather than 1kg.",
          },
          {
            q: "Why are some numbers not scaled?",
            a: "Every number in a line is treated as a quantity, including words such as 2% or a size in a product name. Check the result and adjust any labels by hand.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    factor: numberOption(options["factor"], 2),
  }),
})
