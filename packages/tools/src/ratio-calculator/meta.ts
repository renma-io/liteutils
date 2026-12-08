import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const isMode = (value: string | undefined): value is "ratio" | "proportion" =>
  value === "ratio" || value === "proportion"

/**
 * Ratio and proportion are the same cross-multiplication seen from two
 * angles: simplify A:B, or solve A:B = C:D. Each preset locks the direction
 * and leaves the three numbers visible.
 */
export const meta = defineMeta({
  id: "ratio-calculator",
  kind: "compute",
  layout: "form",
  icon: "scale",
  output: "text",
  fields: {
    mode: F.choice(
      "Mode",
      "ratio",
      [
        ["ratio", "Simplify and scale a ratio"],
        ["proportion", "Solve a proportion"],
      ],
      { control: "segmented" },
    ),
    a: F.number("A", 1920, {
      min: -1_000_000_000,
      max: 1_000_000_000,
      step: 1,
      hint: "The first term. It must not be zero.",
    }),
    b: F.number("B", 1080, {
      min: -1_000_000_000,
      max: 1_000_000_000,
      step: 1,
      hint: "The second term of the first ratio.",
    }),
    c: F.number("C", 16, {
      min: -1_000_000_000,
      max: 1_000_000_000,
      step: 1,
      hint: "In ratio mode this is the new first term; in proportion mode it is the third term.",
    }),
  },
  presets: [
    {
      slug: "ratio-calculator",
      name: "Ratio Calculator",
      description:
        "Simplify any two-number ratio and scale it to a new first term, with the missing term solved exactly.",
      category: "utilities",
      keywords: [
        "ratio calculator",
        "simplify ratio",
        "scale ratio",
        "equivalent ratio",
        "aspect ratio calculator",
      ],
      locked: { mode: "ratio" },
      defaults: { a: 1920, b: 1080, c: 16 },
      copy: {
        example: "1920 : 1080 scaled to 16 → 16 : 9",
        howTo: [
          "Enter the two terms of the ratio",
          "Set the new first term you want",
          "Read the simplified ratio and the matching second term",
        ],
        faq: [
          {
            q: "How does the simplification work?",
            a: "Both terms are scaled to whole numbers by the largest number of decimal places you entered, divided by their greatest common divisor, and then shown with any decimal part left. For example, 1920:1080 has a divisor of 120 and becomes 16:9.",
          },
          {
            q: "Can I use a zero?",
            a: "A zero first term makes the ratio undefined, so it returns a notice. A zero second term is allowed and produces a scale of zero, which is mathematically valid but rarely useful.",
          },
        ],
      },
    },
    {
      slug: "proportion-calculator",
      name: "Proportion Calculator",
      description:
        "Solve A : B = C : D for the missing D with an exact cross-multiplication and a worked check.",
      category: "utilities",
      keywords: [
        "proportion calculator",
        "solve proportion",
        "cross multiplication",
        "missing term",
        "equivalent fractions",
      ],
      locked: { mode: "proportion" },
      defaults: { a: 2, b: 3, c: 4 },
      copy: {
        example: "2 : 3 = 4 : D → D = 6",
        howTo: [
          "Enter A, B and C from A : B = C : D",
          "Leave D out; it is the answer",
          "Check the cross-product line and the equivalent-ratio table",
        ],
        faq: [
          {
            q: "Why can A not be zero?",
            a: "A is the divisor in D = B × C ÷ A. A zero would make the proportion undefined. If your equation starts with zero, rearrange it so the known non-zero term is first.",
          },
          {
            q: "Can the answer be a decimal?",
            a: "Yes. The metric shows the exact value rounded to four decimals when needed, while the stats show the unrounded division. Decimals in the inputs work too; the simplifier scales them to whole numbers first.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => ({
    mode: isMode(options["mode"])
      ? options["mode"]
      : legacySlug === "proportion-calculator"
        ? "proportion"
        : "ratio",
    a: numberOption(options["a"], legacySlug === "proportion-calculator" ? 2 : 1920),
    b: numberOption(options["b"], legacySlug === "proportion-calculator" ? 3 : 1080),
    c: numberOption(options["c"], legacySlug === "proportion-calculator" ? 4 : 16),
  }),
})
