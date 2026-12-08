import { F, defineMeta } from "@liteutils/toolkit"

const SIMULATIONS = ["all", "protanopia", "deuteranopia", "tritanopia", "achromatopsia"] as const

const simulationOption = (value: string | undefined): (typeof SIMULATIONS)[number] => {
  const normal = (value ?? "all").toLowerCase()
  return SIMULATIONS.find((simulation) => simulation === normal) ?? "all"
}

/**
 * Replaces the frozen Color Blind Check page. The preview and colour list keep
 * their old ids, default all-types view and copyable hex output.
 */
export const meta = defineMeta({
  id: "color-blindness-simulator",
  kind: "compute",
  layout: "split-text",
  icon: "eye",
  output: "text",
  accepts: ["text"],
  fields: {
    text: F.text("Colors", "#E76F51\n#2A9D8F\n#F4A261", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".css"],
      hint: "One colour per line, or comma separated. HEX, RGB, HSL, HSV and OKLCH are accepted.",
    }),
    simulation: F.choice("Preview", "all", [
      ["all", "All four types"],
      ["protanopia", "Protanopia"],
      ["deuteranopia", "Deuteranopia"],
      ["tritanopia", "Tritanopia"],
      ["achromatopsia", "Achromatopsia"],
    ]),
  },
  presets: [
    {
      slug: "color-blindness-simulator",
      name: "Color Blindness Simulator",
      description:
        "Preview colours through protanopia, deuteranopia, tritanopia and achromatopsia.",
      category: "design",
      alsoIn: ["health"],
      keywords: [
        "color blindness simulator",
        "color blind preview",
        "deuteranopia",
        "protanopia",
        "accessibility colors",
      ],
      copy: {
        example: "#E76F51 → protanopia #9D6A4C, deuteranopia #9C6B45",
        howTo: [
          "Paste one colour per line, or a comma-separated palette",
          "Choose all four simulations or one deficiency",
          "Copy the simulated hex values into your design notes",
        ],
        faq: [
          {
            q: "How accurate is the preview?",
            a: "The simulation applies a linear-RGB matrix approximation for each deficiency. It is a design check, not a medical diagnosis.",
          },
          {
            q: "Should colour alone carry meaning?",
            a: "No. Pair colour with text, icons or labels; this page helps you spot combinations that would otherwise merge.",
          },
        ],
      },
    },
    {
      slug: "image-color-blindness",
      name: "Image Color Blindness Check",
      description:
        "Check the colours sampled from an image against four color-vision deficiencies.",
      category: "images",
      keywords: [
        "image color blindness",
        "color blind check",
        "image accessibility",
        "deuteranopia image",
        "protanopia palette",
      ],
      defaults: { simulation: "all" },
      copy: {
        example: "a poster palette → #E76F51, #2A9D8F → protanopia and deuteranopia values",
        howTo: [
          "Run Color Extractor on the image, or paste its hex colours here",
          "Choose all four deficiencies or a single one",
          "Copy the simulated values and replace pairs that merge",
        ],
        faq: [
          {
            q: "Does this page read the image file?",
            a: "No. It transforms the colour list; the image itself never leaves your browser. Use Color Extractor first to pull the image's hex values in one local pass, then this page checks that palette.",
          },
          {
            q: "Is this a medical diagnosis?",
            a: "No. The simulation applies a linear-RGB matrix approximation. Treat it as a design check and pair colour with text, icons or labels so meaning never depends on hue alone.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    simulation: simulationOption(options["simulation"]),
  }),
})
