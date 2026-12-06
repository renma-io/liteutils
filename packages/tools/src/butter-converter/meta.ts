import { F, defineMeta } from "@liteutils/toolkit"

const UNITS = ["sticks", "cups", "grams", "tbsp"] as const
type ButterUnit = (typeof UNITS)[number]

const isUnit = (value: string): value is ButterUnit => UNITS.some((unit) => unit === value)

const unitOption = (value: string | undefined, fallback: ButterUnit): ButterUnit =>
  value !== undefined && isUnit(value) ? value : fallback

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "butter-converter",
  kind: "compute",
  layout: "form",
  icon: "pot",
  output: "text",
  fields: {
    amount: F.number("Amount", 1, {
      min: 0,
      step: 0.25,
    }),
    unit: F.choice("Unit", "sticks", [
      ["sticks", "US sticks"],
      ["cups", "Cups"],
      ["grams", "Grams"],
      ["tbsp", "Tablespoons"],
    ]),
  },
  presets: [
    {
      slug: "butter-converter",
      name: "Butter Converter",
      description:
        "Convert butter between US sticks, cups, grams and tablespoons, with every equivalent in one conversion.",
      category: "kitchen",
      keywords: [
        "butter converter",
        "sticks of butter",
        "butter grams",
        "cups to grams",
        "tablespoons",
      ],
      legacySlugs: [],
      copy: {
        example: "1 US stick → 113 g → ½ cup → 8 tbsp",
        howTo: [
          "Enter the amount and choose its unit",
          "Read the butter weight and every equivalent",
          "Use grams for the most consistent baking results",
        ],
        faq: [
          {
            q: "How much does a US stick of butter weigh?",
            a: "A US stick is 113 g, which is 8 tablespoons or half a US cup. The wrapper markings make it easy to cut without a scale.",
          },
          {
            q: "Why do Australian sticks differ?",
            a: "Australian butter sticks are usually 250 g, not 113 g. This converter uses the US stick throughout, so check the wrapper before substituting.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    amount: numberOption(options["amount"], 1),
    unit: unitOption(options["unit"], "sticks"),
  }),
})
