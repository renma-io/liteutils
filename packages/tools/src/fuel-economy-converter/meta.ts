import { F, defineMeta } from "@liteutils/toolkit"

const FUEL_UNITS = ["us-mpg", "uk-mpg", "l-100km", "km-l"] as const

const DISTANCE_UNITS = ["km", "mi"] as const
const PRICE_UNITS = ["liter", "us-gallon", "uk-gallon"] as const

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const choiceOption = <T extends string>(
  value: string | undefined,
  options: ReadonlyArray<T>,
  fallback: T,
): T => options.find((option) => option === value) ?? fallback

export const meta = defineMeta({
  id: "fuel-economy-converter",
  kind: "compute",
  layout: "form",
  icon: "compass",
  output: "text",
  fields: {
    value: F.number("Consumption", 30, { min: 0.01, step: 0.1 }),
    fromUnit: F.choice("Unit", "us-mpg", [
      ["us-mpg", "US mpg"],
      ["uk-mpg", "UK mpg"],
      ["l-100km", "L/100 km"],
      ["km-l", "km/L"],
    ]),
    distance: F.number("Trip distance", 0, {
      min: 0,
      step: 1,
      hint: "Optional. Add a distance to estimate fuel for the trip.",
    }),
    distanceUnit: F.choice("Distance unit", "km", [
      ["km", "Kilometres"],
      ["mi", "Miles"],
    ]),
    fuelPrice: F.number("Fuel price", 0, {
      min: 0,
      step: 0.01,
      hint: "Optional. Enter the price in the unit below.",
    }),
    priceUnit: F.choice("Price unit", "liter", [
      ["liter", "Per litre"],
      ["us-gallon", "Per US gallon"],
      ["uk-gallon", "Per UK gallon"],
    ]),
  },
  presets: [
    {
      slug: "fuel-economy-converter",
      name: "Fuel Economy Converter",
      description:
        "Convert US mpg, UK mpg, L/100 km and km/L, and estimate the fuel and cost for a trip.",
      category: "utilities",
      keywords: ["fuel economy", "mpg to l/100km", "fuel consumption", "trip cost", "km per litre"],
      legacySlugs: [],
      copy: {
        example: "30 US mpg → 7.84 L/100 km · 36.03 UK mpg · 12.75 km/L",
        howTo: [
          "Enter the fuel consumption and choose its unit",
          "Add an optional trip distance in kilometres or miles",
          "Add a fuel price to estimate the trip cost",
        ],
        faq: [
          {
            q: "Which gallon does UK mpg use?",
            a: "UK mpg uses the imperial gallon (4.54609 litres), while US mpg uses the US gallon (3.785411784 litres). They are not interchangeable.",
          },
          {
            q: "How is trip fuel estimated?",
            a: "The calculator converts the consumption to litres per 100 km, multiplies by the trip distance, and uses the chosen price unit. It assumes a steady consumption for the whole trip.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    value: numberOption(options["value"], 30),
    fromUnit: choiceOption(options["fromUnit"], FUEL_UNITS, "us-mpg"),
    distance: Math.max(0, numberOption(options["distance"], 0)),
    distanceUnit: choiceOption(options["distanceUnit"], DISTANCE_UNITS, "km"),
    fuelPrice: Math.max(0, numberOption(options["fuelPrice"], 0)),
    priceUnit: choiceOption(options["priceUnit"], PRICE_UNITS, "liter"),
  }),
})
