import { F, defineMeta } from "@liteutils/toolkit"

const HARMONIES = ["complementary", "analogous", "triadic", "tetradic"] as const

type Harmony = (typeof HARMONIES)[number]

const isHarmony = (value: string): value is Harmony =>
  (HARMONIES as ReadonlyArray<string>).includes(value)

export const meta = defineMeta({
  id: "palette-generator",
  kind: "compute",
  layout: "hero",
  icon: "palette",
  output: "css",
  fields: {
    base: F.color("Base color", "#F4A261"),
    harmony: F.choice("Harmony", "complementary", [
      ["complementary", "Complementary"],
      ["analogous", "Analogous"],
      ["triadic", "Triadic"],
      ["tetradic", "Tetradic"],
    ]),
    steps: F.number("Shades and tints", 5, { min: 1, max: 12, step: 1 }),
  },
  presets: [
    {
      slug: "palette-generator",
      name: "Palette Generator",
      description:
        "Grow a base color into a harmony, a run of shades and tints, and ready-to-paste CSS variables.",
      category: "design",
      keywords: ["palette generator", "color harmony", "shades", "tints", "css variables"],
      legacySlugs: [],
      copy: {
        example: "#F4A261 → complement #61B3F4 and five shades and tints",
        howTo: [
          "Choose a base color",
          "Pick a harmony and how many shades and tints you want",
          "Copy the swatch values or the CSS custom properties",
        ],
        faq: [
          {
            q: "What is the difference between a shade and a tint?",
            a: "A shade mixes the base with black, so it is darker. A tint mixes it with white, so it is lighter.",
          },
          {
            q: "Are the CSS variable names safe to use?",
            a: "Yes. Each name is lower-case and hyphenated, so the block can be pasted straight into a stylesheet.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const base = options["base"]
    const harmony = options["harmony"]
    const steps = Number.parseInt(options["steps"] ?? "5", 10)
    return {
      base: base === undefined || base.trim().length === 0 ? "#F4A261" : base,
      harmony: harmony !== undefined && isHarmony(harmony) ? harmony : "complementary",
      steps: Number.isFinite(steps) ? Math.min(12, Math.max(1, steps)) : 5,
    }
  },
})
