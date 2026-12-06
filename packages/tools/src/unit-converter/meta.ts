import { F, defineMeta } from "@liteutils/toolkit"
import { UNIT_CATEGORIES, UNIT_CATEGORY_OPTIONS, UNIT_OPTIONS, type UnitCategory } from "./units.ts"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value.replaceAll(",", ""))
  return Number.isFinite(parsed) ? parsed : fallback
}

const categoryOf = (value: string | undefined): UnitCategory => {
  if (value !== undefined && (UNIT_CATEGORIES as ReadonlyArray<string>).includes(value)) {
    return value as UnitCategory
  }
  return "length"
}

export const meta = defineMeta({
  id: "unit-converter",
  kind: "compute",
  layout: "form",
  icon: "ruler",
  output: "text",
  fields: {
    category: F.choice("Category", "length", UNIT_CATEGORY_OPTIONS, { control: "select" }),
    value: F.number("Value", 1, {
      step: 0.1,
      hint: "The amount written in the from unit.",
    }),
    fromUnit: F.choice("From unit", "m", UNIT_OPTIONS, { control: "select" }),
    toUnit: F.choice("To unit", "ft", UNIT_OPTIONS, { control: "select" }),
  },
  presets: [
    {
      slug: "unit-converter",
      name: "Unit Converter",
      description:
        "Convert length, mass, temperature, area, volume, speed, pressure, energy, power and data units.",
      category: "utilities",
      keywords: [
        "unit converter",
        "measurement converter",
        "metric imperial",
        "length weight temperature",
        "unit conversion",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "1 m → 3.28084 ft, with the whole length table",
        howTo: [
          "Pick the category of measurement",
          "Enter the value and choose the from and to units",
          "Read the converted answer and the full comparison table",
        ],
        faq: [
          {
            q: "Why are units from other categories in the list?",
            a: "The from and to lists share one catalogue so the unit keys stay stable. Choose a pair that belongs to the selected category; a mismatch gets a notice.",
          },
          {
            q: "How precise are the results?",
            a: "Factors are exact definitions where possible and results show up to six decimals without trailing zeros. Very large or very small values switch to scientific notation.",
          },
          {
            q: "What is the difference between kB and KiB?",
            a: "A kilobyte is 1,000 bytes, while a kibibyte is 1,024 bytes. The data category lists both so storage and memory figures do not have to be guessed.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    category: categoryOf(options["category"]),
    value: numberOption(options["value"], 1),
    fromUnit: options["fromUnit"] ?? "m",
    toUnit: options["toUnit"] ?? "ft",
  }),
})
