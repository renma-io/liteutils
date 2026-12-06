import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number): number => Math.max(minimum, value)

export const meta = defineMeta({
  id: "baking-pan-converter",
  kind: "compute",
  layout: "form",
  icon: "pot",
  output: "text",
  fields: {
    shape: F.choice("Pan shape", "round", [
      ["round", "Round"],
      ["square", "Square"],
    ]),
    diameter: F.number("Diameter or side", 20, {
      min: 1,
      step: 0.5,
      unit: "cm",
      hint: "The inside measurement across a round pan or along one side of a square pan.",
    }),
    depth: F.number("Depth", 5, {
      min: 0.5,
      step: 0.5,
      unit: "cm",
    }),
  },
  presets: [
    {
      slug: "baking-pan-converter",
      name: "Pan Match",
      description:
        "Match a round or square baking pan by area and volume and find its closest equivalent size.",
      category: "kitchen",
      keywords: [
        "baking pan converter",
        "cake pan sizes",
        "pan substitution",
        "round square pan",
        "pan area",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "20 cm round pan → 314.2 cm², 1.57 L, 17.7 cm square equivalent",
        howTo: [
          "Choose a round or square pan",
          "Enter the inside diameter or side and the depth",
          "Read the area, volume and equivalent pan sizes",
        ],
        faq: [
          {
            q: "Can I swap a round pan for a square one?",
            a: "Match the area when the depth stays the same. A 20 cm round pan and a 17.7 cm square pan both hold about the same volume at 5 cm deep.",
          },
          {
            q: "Will the baking time change?",
            a: "Possibly. Even at the same volume, a different pan shape changes how heat reaches the centre. Start checking earlier and rely on the recipe's doneness test.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    shape: options["shape"] === "square" ? "square" : "round",
    diameter: clamp(numberOption(options["diameter"], 20), 1),
    depth: clamp(numberOption(options["depth"], 5), 0.5),
  }),
})
