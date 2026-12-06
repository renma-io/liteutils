import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/**
 * Replaces the legacy `border-radius` page. The inventory proposed sharing a
 * `css-shadow` implementation, but the fields and answer contract differ, so
 * this page stays a separate implementation.
 */
export const meta = defineMeta({
  id: "border-radius",
  kind: "compute",
  layout: "form",
  icon: "square",
  output: "css",
  fields: {
    mode: F.choice("Mode", "rounded", [
      ["rounded", "Rounded corners"],
      ["organic", "Organic blob"],
    ]),
    unit: F.choice("Corner unit", "px", [
      ["px", "Pixels"],
      ["%", "Percent"],
    ]),
    topLeft: F.number("Top left", 12, { min: 0, max: 500, step: 1 }),
    topRight: F.number("Top right", 4, { min: 0, max: 500, step: 1 }),
    bottomRight: F.number("Bottom right", 12, { min: 0, max: 500, step: 1 }),
    bottomLeft: F.number("Bottom left", 4, { min: 0, max: 500, step: 1 }),
  },
  presets: [
    {
      slug: "border-radius",
      name: "Border Radius",
      description:
        "Set each corner of a border-radius, switch between pixels and percent, and copy a CSS-ready shape.",
      category: "design",
      keywords: [
        "border radius",
        "corner rounder",
        "rounded corners",
        "css radius",
        "organic blob",
      ],
      legacySlugs: [],
      copy: {
        example: "12 / 4 / 12 / 4 px → border-radius: 12px 4px 12px 4px;",
        howTo: [
          "Choose rounded corners or an organic blob",
          "Set each corner, and switch the unit if you need percent",
          "Copy the border-radius declaration into your stylesheet",
        ],
        faq: [
          {
            q: "Can I make a blob?",
            a: "Yes. Switch Mode to Organic blob. The four values become horizontal radii and the matching percentages are derived on the other side of the slash.",
          },
          {
            q: "What does the slash mean?",
            a: "A slash separates the horizontal radii from the vertical radii. One value before the slash and one after describe an ellipse at that corner.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const rawMode = (options["mode"] ?? "rounded").toLowerCase()
    return {
      mode: rawMode.includes("organic") || rawMode.includes("blob") ? "organic" : "rounded",
      unit: (options["unit"] ?? "px").toLowerCase() === "%" ? "%" : "px",
      topLeft: clamp(numberOption(options["topLeft"] ?? options["tl"], 12), 0, 500),
      topRight: clamp(numberOption(options["topRight"] ?? options["tr"], 4), 0, 500),
      bottomRight: clamp(numberOption(options["bottomRight"] ?? options["br"], 12), 0, 500),
      bottomLeft: clamp(numberOption(options["bottomLeft"] ?? options["bl"], 4), 0, 500),
    }
  },
})
