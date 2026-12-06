import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const INGREDIENTS = ["flour", "sugar", "butter", "rice", "cocoa", "water"] as const
type Ingredient = (typeof INGREDIENTS)[number]

const isIngredient = (value: string): value is Ingredient =>
  INGREDIENTS.some((ingredient) => ingredient === value)

const UNITS = ["cups", "tbsp", "tsp", "ml"] as const
type Unit = (typeof UNITS)[number]

const isUnit = (value: string): value is Unit => UNITS.some((unit) => unit === value)

export const meta = defineMeta({
  id: "ingredient-converter",
  kind: "compute",
  layout: "form",
  icon: "scale",
  output: "text",
  fields: {
    ingredient: F.choice(
      "Ingredient",
      "flour",
      [
        ["flour", "All-purpose flour"],
        ["sugar", "Granulated sugar"],
        ["butter", "Butter"],
        ["rice", "Rice"],
        ["cocoa", "Cocoa powder"],
        ["water", "Water"],
      ],
      { control: "select" },
    ),
    amount: F.number("Amount", 1, {
      min: 0,
      step: 0.25,
    }),
    unit: F.choice(
      "Unit",
      "cups",
      [
        ["cups", "Cups"],
        ["tbsp", "Tablespoons"],
        ["tsp", "Teaspoons"],
        ["ml", "Millilitres"],
      ],
      { control: "select" },
    ),
  },
  presets: [
    {
      slug: "ingredient-converter",
      name: "Ingredient Converter",
      description:
        "Convert cups, tablespoons, teaspoons and millilitres to grams for common baking ingredients by density.",
      category: "kitchen",
      keywords: [
        "ingredient converter",
        "cups to grams",
        "tablespoons to grams",
        "baking conversion",
        "flour weight",
      ],
      legacySlugs: [],
      copy: {
        example: "1 cup all-purpose flour → 127.2 g",
        howTo: [
          "Choose the ingredient and the unit you measured with",
          "Enter the amount, using decimals for fractions",
          "Read the gram weight and the equivalent cups, tablespoons and millilitres",
        ],
        faq: [
          {
            q: "Why does a cup of flour not always weigh the same?",
            a: "Flour settles and packs differently, and wholemeal or coarser grinds are denser. The calculator uses a typical density, so weigh your own scoop once if a recipe is sensitive.",
          },
          {
            q: "Which cup size is used?",
            a: "The calculator uses a 240 ml US customary cup, 15 ml tablespoon and 5 ml teaspoon. Australian tablespoons hold 20 ml, so spoon counts may differ.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const ingredient = options["ingredient"]
    const unit = options["unit"]
    return {
      ingredient:
        ingredient !== undefined && isIngredient(ingredient) ? ingredient : ("flour" as const),
      amount: numberOption(options["amount"], 1),
      unit: unit !== undefined && isUnit(unit) ? unit : ("cups" as const),
    }
  },
})
