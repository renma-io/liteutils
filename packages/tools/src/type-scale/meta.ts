import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/** Replaces the legacy `type-scale` page with the same rem conversion and CSS. */
export const meta = defineMeta({
  id: "type-scale",
  kind: "compute",
  layout: "form",
  icon: "type",
  output: "css",
  fields: {
    base: F.number("Base size", 16, { min: 1, max: 256, step: 1, unit: "px" }),
    ratio: F.number("Ratio", 1.25, { min: 1.01, max: 4, step: 0.01 }),
    steps: F.number("Steps", 6, { min: 1, max: 24, step: 1 }),
  },
  presets: [
    {
      slug: "type-scale",
      name: "Type Scale",
      description:
        "Generate a modular typographic scale in pixels and rem, with CSS custom properties and utility classes.",
      category: "design",
      keywords: [
        "type scale",
        "modular scale",
        "typography scale",
        "font size scale",
        "css type scale",
      ],
      legacySlugs: [],
      copy: {
        example: "16px base at a 1.25 ratio → 16, 20, 25, 31.25px and their rem values",
        howTo: [
          "Set the base font size in pixels",
          "Choose a modular ratio such as 1.25 or 1.333",
          "Set the number of steps and copy the CSS variables",
        ],
        faq: [
          {
            q: "Can I use a custom base?",
            a: "Yes. The base can be any size from 1 to 256 pixels. Rem values still divide by the browser's 16px root, matching the old page.",
          },
          {
            q: "Which ratio should I pick?",
            a: "1.125 to 1.2 is a tight interface scale, 1.25 is a common editorial scale, and 1.333 or 1.414 gives stronger jumps between headings.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    base: clamp(numberOption(options["base"] ?? options["baseSize"], 16), 1, 256),
    ratio: clamp(numberOption(options["ratio"] ?? options["scale"], 1.25), 1.01, 4),
    steps: Math.round(clamp(numberOption(options["steps"] ?? options["count"], 6), 1, 24)),
  }),
})
