import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "coffee-ratio",
  kind: "compute",
  layout: "form",
  icon: "droplet",
  output: "text",
  fields: {
    coffee: F.number("Coffee", 18, {
      min: 0,
      step: 0.5,
      unit: "g",
    }),
    ratio: F.text("Ratio", "1:16", {
      placeholder: "1:16",
      hint: "Coffee : water. 1:16 is a good pour-over start.",
    }),
    water: F.number("Water (optional)", 0, {
      min: 0,
      step: 1,
      unit: "g",
      hint: "Set the water weight to solve for coffee instead.",
    }),
  },
  presets: [
    {
      slug: "coffee-ratio",
      name: "Coffee Ratio Calculator",
      description:
        "Find the water or coffee weight for a brew ratio, with an optional water target and a cup-size guide.",
      category: "kitchen",
      keywords: [
        "coffee ratio",
        "coffee to water",
        "brew ratio",
        "pour over ratio",
        "coffee grams",
      ],
      legacySlugs: [],
      copy: {
        example: "18 g coffee at 1:16 → 288 g water",
        howTo: [
          "Enter the coffee weight and a ratio such as 1:16",
          "Leave water at zero to calculate it, or set a water target",
          "Weigh both and adjust the ratio to taste",
        ],
        faq: [
          {
            q: "What does 1:16 mean?",
            a: "One part coffee to sixteen parts water by weight. With 18 g of coffee that is 288 g of water, which is close to 288 ml.",
          },
          {
            q: "Should I use a stronger or weaker ratio?",
            a: "A shorter ratio such as 1:15 uses more coffee per water and tastes stronger. A longer ratio such as 1:17 is lighter. Change one variable at a time.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    coffee: numberOption(options["coffee"], 18),
    ratio: options["ratio"] ?? "1:16",
    water: numberOption(options["water"], 0),
  }),
})
