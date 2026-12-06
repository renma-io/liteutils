import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = ["200g flour", "400g tomatoes", "1 tsp salt"].join("\n")

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "recipe-scaler",
  kind: "compute",
  layout: "split-text",
  icon: "scale",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Ingredients", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One ingredient per line, such as 200g flour",
    }),
    fromServings: F.number("From servings", 4, {
      min: 1,
      step: 1,
      unit: "servings",
    }),
    toServings: F.number("To servings", 6, {
      min: 1,
      step: 1,
      unit: "servings",
    }),
  },
  presets: [
    {
      slug: "recipe-scaler",
      name: "Recipe Scaler",
      description:
        "Scale every ingredient quantity from one serving count to another while keeping each unit.",
      category: "kitchen",
      keywords: [
        "recipe scaler",
        "recipe multiplier",
        "servings converter",
        "scale ingredients",
        "cooking quantities",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "4 → 6 servings; 200 g flour → 300 g",
        howTo: [
          "Paste the ingredient list, one ingredient per line",
          "Set the original and target serving counts",
          "Copy the scaled list and adjust seasoning at the end",
        ],
        faq: [
          {
            q: "Does it convert units?",
            a: "No. It keeps the unit and scales the number. Convert grams, cups or tablespoons first if the units need to change.",
          },
          {
            q: "Why are fractions split?",
            a: "Each number is scaled on its own, so a mixed number such as 1 1/2 cups becomes two separate scaled numbers. Write it as 1.5 for a clean result.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    fromServings: numberOption(options["fromServings"], 4),
    toServings: numberOption(options["toServings"], 6),
  }),
})
