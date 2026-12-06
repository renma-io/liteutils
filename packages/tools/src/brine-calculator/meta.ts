import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export const meta = defineMeta({
  id: "brine-calculator",
  kind: "compute",
  layout: "form",
  icon: "droplet",
  output: "text",
  fields: {
    mode: F.choice("Brine type", "wet", [
      ["wet", "Wet brine"],
      ["dry", "Dry brine"],
    ]),
    water: F.number("Water", 1, {
      min: 0,
      step: 0.1,
      unit: "L",
      hint: "Used for a wet brine.",
    }),
    salt: F.number("Salt", 5, {
      min: 0.1,
      max: 30,
      step: 0.1,
      unit: "%",
    }),
    food: F.number("Food weight", 0, {
      min: 0,
      step: 10,
      unit: "g",
      hint: "Required for a dry brine.",
    }),
  },
  presets: [
    {
      slug: "brine-calculator",
      name: "Brine Calculator",
      description:
        "Calculate salt for a wet or dry brine from water, salt percentage and food weight, with both brine styles.",
      category: "kitchen",
      keywords: ["brine calculator", "wet brine", "dry brine", "salt percentage", "brining"],
      legacySlugs: [],
      copy: {
        example: "1 L water at 5% salt → 50 g salt",
        howTo: [
          "Choose a wet or dry brine",
          "Enter the water, salt percentage and food weight",
          "Weigh the salt and keep the food refrigerated",
        ],
        faq: [
          {
            q: "Is the salt percentage by water or food weight?",
            a: "A wet brine measures salt against the water's weight, where 1 L of water is 1,000 g. A dry brine measures salt against the food's weight.",
          },
          {
            q: "Why does a dry brine need the food weight?",
            a: "There is no water to measure against, so the food weight is the only base for the salt percentage. Without it the calculator cannot give a safe amount.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: options["mode"] === "dry" ? "dry" : "wet",
    water: numberOption(options["water"], 1),
    salt: numberOption(options["salt"], 5),
    food: numberOption(options["food"], 0),
  }),
})
