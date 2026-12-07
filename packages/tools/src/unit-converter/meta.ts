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
    {
      slug: "length-converter",
      name: "Length Converter",
      description:
        "Convert metres, feet, miles and other length units, with a table for the whole category.",
      category: "utilities",
      alsoIn: [],
      keywords: ["length converter", "metres to feet", "miles to km", "distance converter"],
      locked: { category: "length" },
      defaults: { value: 1, fromUnit: "m", toUnit: "ft" },
      copy: {
        example: "1 m → 3.28084 ft, with the whole length table",
        howTo: [
          "Enter the length in the from unit",
          "Choose the unit you want the answer in",
          "Read the converted value and the full comparison table",
        ],
        faq: [
          {
            q: "Which mile does this use?",
            a: "The international mile, exactly 1,609.344 metres. Nautical miles are listed separately.",
          },
          {
            q: "Can I convert a fraction of a metre?",
            a: "Yes. Enter any decimal value, including small ones; results switch to scientific notation below 0.0000001.",
          },
        ],
      },
    },
    {
      slug: "weight-converter",
      name: "Weight Converter",
      description:
        "Convert kilograms, pounds, ounces and stone, with the exact factor for every mass unit.",
      category: "utilities",
      alsoIn: [],
      keywords: ["weight converter", "kg to lb", "pounds to kilograms", "mass converter"],
      locked: { category: "mass" },
      defaults: { value: 1, fromUnit: "kg", toUnit: "lb" },
      copy: {
        example: "1 kg → 2.204623 lb",
        howTo: [
          "Enter the mass in the from unit",
          "Choose kilograms, pounds, ounces, stone or a metric unit",
          "Read the converted value and the full mass table",
        ],
        faq: [
          {
            q: "Is weight the same as mass here?",
            a: "The converter treats the inputs as mass, which is what a scale reports in everyday use. It does not apply local gravity.",
          },
          {
            q: "Which pound is used?",
            a: "The international avoirdupois pound, exactly 0.45359237 kilograms. The ounce and stone use the same definition.",
          },
        ],
      },
    },
    {
      slug: "area-converter",
      name: "Area Converter",
      description:
        "Convert square metres, square feet, acres and hectares for rooms, plots and floor plans.",
      category: "utilities",
      alsoIn: [],
      keywords: ["area converter", "square metres to feet", "acres to hectares", "area calculator"],
      locked: { category: "area" },
      defaults: { value: 1, fromUnit: "m2", toUnit: "ft2" },
      copy: {
        example: "1 m² → 10.76391 ft²",
        howTo: [
          "Enter the area in the from unit",
          "Choose square metres, square feet, acres or hectares",
          "Read the converted value and the full area table",
        ],
        faq: [
          {
            q: "How big is an acre?",
            a: "One acre is 4,046.8564224 square metres, or 43,560 square feet. The table lists hectares for larger plots.",
          },
          {
            q: "Can I use this for a room?",
            a: "Yes. Measure the room in metres or feet, enter the area, and convert it to the unit the listing or plan uses.",
          },
        ],
      },
    },
    {
      slug: "volume-converter",
      name: "Volume Converter",
      description:
        "Convert litres, millilitres, cups, pints and gallons, including US cooking measures.",
      category: "utilities",
      alsoIn: [],
      keywords: ["volume converter", "litres to gallons", "cups to ml", "liquid measure"],
      locked: { category: "volume" },
      defaults: { value: 1, fromUnit: "l", toUnit: "gallon" },
      copy: {
        example: "1 L → 0.264172 gal (US)",
        howTo: [
          "Enter the volume in the from unit",
          "Choose litres, millilitres, cups, pints or gallons",
          "Read the converted value and the full volume table",
        ],
        faq: [
          {
            q: "Are the cups and gallons US measures?",
            a: "Yes. The cooking units use the US customary definitions, so a cup is 236.5882365 millilitres and a gallon is 3.785411784 litres.",
          },
          {
            q: "What about imperial gallons?",
            a: "This implementation lists US liquid measures. An imperial gallon is larger; it is not shown to avoid mixing the two systems.",
          },
        ],
      },
    },
    {
      slug: "speed-converter",
      name: "Speed Converter",
      description:
        "Convert kilometres per hour, miles per hour, metres per second, knots and feet per second.",
      category: "utilities",
      alsoIn: [],
      keywords: ["speed converter", "kmh to mph", "knots converter", "velocity converter"],
      locked: { category: "speed" },
      defaults: { value: 1, fromUnit: "kmh", toUnit: "mph" },
      copy: {
        example: "1 km/h → 0.621371 mph",
        howTo: [
          "Enter the speed in the from unit",
          "Choose kilometres per hour, miles per hour, knots or another unit",
          "Read the converted value and the full speed table",
        ],
        faq: [
          {
            q: "Which mile per hour is used?",
            a: "The international mile per hour, exactly 0.44704 metres per second. A knot is 1,852 metres per hour.",
          },
          {
            q: "Can I convert a runway or boat speed?",
            a: "Yes. Knots are listed for boats and aviation; feet per second is available for shorter distances.",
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
