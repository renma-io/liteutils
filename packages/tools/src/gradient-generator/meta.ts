import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/** Replaces the legacy `gradient-generator` page with the same stop parser. */
export const meta = defineMeta({
  id: "gradient-generator",
  kind: "compute",
  layout: "form",
  icon: "palette",
  output: "css",
  fields: {
    type: F.choice("Gradient type", "linear", [
      ["linear", "Linear"],
      ["radial", "Radial"],
      ["conic", "Conic"],
    ]),
    angle: F.number("Angle", 135, { min: 0, max: 360, step: 1, unit: "deg" }),
    shape: F.choice("Radial shape", "circle", [
      ["circle", "Circle"],
      ["ellipse", "Ellipse"],
    ]),
    position: F.text("Position", "center", {
      hint: "Any CSS position, such as center or 50% 40%.",
    }),
    colors: F.text("Colors and stops", "#F4A261, #E76F51", {
      multiline: true,
      mono: true,
      hint: "Comma or newline separated. Add a stop with 0%, 40%, or 80%.",
    }),
  },
  presets: [
    {
      slug: "gradient-generator",
      name: "Gradient Generator",
      description:
        "Build linear, radial and conic CSS gradients from color stops, with a copy-ready background declaration.",
      category: "design",
      keywords: [
        "gradient generator",
        "css gradient",
        "linear gradient",
        "radial gradient",
        "conic gradient",
      ],
      legacySlugs: [],
      copy: {
        example: "#F4A261, #E76F51 at 135° → linear-gradient(135deg, #F4A261, #E76F51)",
        howTo: [
          "Choose linear, radial or conic",
          "Set the angle, radial shape and position",
          "Paste two or more colors, adding a stop such as 40% when needed",
        ],
        faq: [
          {
            q: "Can I copy the CSS?",
            a: "Yes. The result includes a short background declaration and a full preview class, both ready to copy.",
          },
          {
            q: "Which color formats can I use?",
            a: "HEX, RGB, HSL, HSV, OKLCH and the common CSS color names. Stops can be separated by commas, semicolons or new lines.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const type = (options["type"] ?? options["gradientType"] ?? "linear").toLowerCase()
    const shape = (options["shape"] ?? options["radialShape"] ?? "circle").toLowerCase()
    const position = (options["position"] ?? options["at"] ?? "center").trim()
    const colors =
      options["colors"] ?? options["stops"] ?? options["colorsAndStops"] ?? "#F4A261, #E76F51"
    return {
      type: type === "radial" || type === "conic" ? type : "linear",
      angle: clamp(numberOption(options["angle"] ?? options["degrees"], 135), 0, 360),
      shape: shape === "ellipse" ? "ellipse" : "circle",
      position: position.length === 0 ? "center" : position,
      colors: colors.trim().length === 0 ? "#F4A261, #E76F51" : colors,
    }
  },
})
