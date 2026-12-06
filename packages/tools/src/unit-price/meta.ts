import { F, defineMeta } from "@liteutils/toolkit"

const UNITS = ["g", "kg", "ml", "l", "piece"] as const
type Unit = (typeof UNITS)[number]

const isUnit = (value: string): value is Unit => UNITS.some((unit) => unit === value)

const unitOption = (value: string | undefined, fallback: Unit): Unit =>
  value !== undefined && isUnit(value) ? value : fallback

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const UNIT_OPTIONS = [
  ["g", "Grams"],
  ["kg", "Kilograms"],
  ["ml", "Millilitres"],
  ["l", "Litres"],
  ["piece", "Pieces"],
] as const

export const meta = defineMeta({
  id: "unit-price",
  kind: "compute",
  layout: "form",
  icon: "scale",
  output: "text",
  fields: {
    priceA: F.number("Item A price", 4, {
      min: 0.01,
      step: 0.01,
      prefix: "$",
    }),
    sizeA: F.number("Item A size", 500, {
      min: 0.01,
      step: 1,
    }),
    unitA: F.choice("Item A unit", "g", UNIT_OPTIONS),
    priceB: F.number("Item B price", 5.4, {
      min: 0.01,
      step: 0.01,
      prefix: "$",
    }),
    sizeB: F.number("Item B size", 750, {
      min: 0.01,
      step: 1,
    }),
    unitB: F.choice("Item B unit", "g", UNIT_OPTIONS),
  },
  presets: [
    {
      slug: "unit-price",
      name: "Unit Price Comparison",
      description:
        "Compare two package prices by unit and see which is cheaper per gram, kilogram, millilitre, litre or piece.",
      category: "business",
      alsoIn: ["utilities"],
      keywords: [
        "unit price",
        "price per gram",
        "price comparison",
        "cost per unit",
        "better value",
      ],
      legacySlugs: [],
      copy: {
        example: "$4.00 for 500 g vs $5.40 for 750 g → Item B is 10.0% cheaper per gram",
        howTo: [
          "Enter each item's price, size and unit",
          "Use grams with kilograms, or millilitres with litres",
          "Read the per-unit cost and the cheaper item",
        ],
        faq: [
          {
            q: "Why do the units need to match?",
            a: "Mass and volume are different things, so a price per gram cannot be compared with a price per millilitre. Choose compatible units for both items and the converter normalises them first.",
          },
          {
            q: "Do the prices include tax?",
            a: "The comparison uses the prices you enter. Add sales tax or delivery to both prices first if you want the shelf-edge cost rather than the sticker price.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    priceA: numberOption(options["priceA"], 4),
    sizeA: numberOption(options["sizeA"], 500),
    unitA: unitOption(options["unitA"], "g"),
    priceB: numberOption(options["priceB"], 5.4),
    sizeB: numberOption(options["sizeB"], 750),
    unitB: unitOption(options["unitB"], "g"),
  }),
})
