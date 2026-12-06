import { F, defineMeta } from "@liteutils/toolkit"

const UNITS = ["px", "rem", "em", "pt", "percent"] as const
type TypographyUnit = (typeof UNITS)[number]

const isUnit = (value: string): value is TypographyUnit => UNITS.some((unit) => unit === value)

const unitOption = (value: string | undefined, fallback: TypographyUnit): TypographyUnit =>
  value !== undefined && isUnit(value) ? value : fallback

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "typography-converter",
  kind: "compute",
  layout: "form",
  icon: "type",
  output: "text",
  fields: {
    value: F.number("Value", 16, {
      min: 0,
      step: 0.1,
    }),
    fromUnit: F.choice("From", "px", [
      ["px", "Pixels (px)"],
      ["rem", "Root em (rem)"],
      ["em", "Em (em)"],
      ["pt", "Points (pt)"],
      ["percent", "Percent (%)"],
    ]),
    toUnit: F.choice("To", "rem", [
      ["px", "Pixels (px)"],
      ["rem", "Root em (rem)"],
      ["em", "Em (em)"],
      ["pt", "Points (pt)"],
      ["percent", "Percent (%)"],
    ]),
    rootSize: F.number("Root size", 16, {
      min: 1,
      step: 1,
      unit: "px",
      hint: "The base for rem values.",
    }),
    parentSize: F.number("Parent size", 16, {
      min: 1,
      step: 1,
      unit: "px",
      hint: "The base for em and percent values.",
    }),
  },
  presets: [
    {
      slug: "typography-converter",
      name: "Typography Converter",
      description:
        "Convert px, rem, em, points and percent against a root or parent size, with every equivalent in one table.",
      category: "utilities",
      alsoIn: ["design"],
      keywords: [
        "typography converter",
        "px to rem",
        "rem to px",
        "em converter",
        "point to pixel",
      ],
      legacySlugs: [],
      copy: {
        example: "16 px at a 16 px root → 1 rem · 12 pt · 100% of the parent",
        howTo: [
          "Enter the value and choose its unit",
          "Set the root size, and the parent size for em or percent",
          "Read the target conversion and every equivalent in the table",
        ],
        faq: [
          {
            q: "When do I use rem instead of em?",
            a: "Rem is relative to the root font size, so it stays the same anywhere in the document. Em is relative to the parent element, so nested elements can change its effective size.",
          },
          {
            q: "Why is the point value smaller than the pixel value?",
            a: "One CSS pixel is 1/96 inch and one point is 1/72 inch. The converter uses the usual 96 dpi reference, so 16 px equals 12 pt.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    value: numberOption(options["value"], 16),
    fromUnit: unitOption(options["fromUnit"], "px"),
    toUnit: unitOption(options["toUnit"], "rem"),
    rootSize: numberOption(options["rootSize"], 16),
    parentSize: numberOption(options["parentSize"], 16),
  }),
})
