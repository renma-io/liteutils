import { F, defineMeta } from "@liteutils/toolkit"

export const meta = defineMeta({
  id: "color-tools",
  kind: "compute",
  layout: "form",
  icon: "palette",
  output: "text",
  fields: {
    color: F.color("Color", "#F4A261"),
    name: F.text("Label (optional)", "Marigold", {
      hint: "A note that travels with the converted values.",
    }),
  },
  presets: [
    {
      slug: "color-tools",
      name: "Color Picker",
      description:
        "Pick one color and read its HEX, RGB, HSL, HSV, OKLCH, alpha and CSS variables together.",
      category: "design",
      alsoIn: ["developer"],
      keywords: ["color picker", "hex to rgb", "hsl", "oklch", "css color", "color converter"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "#F4A261 → rgb(244,162,97), hsl(27, 87%, 67%)",
        howTo: [
          "Choose a color with the swatch or type a HEX, RGB, HSL, HSV or OKLCH value",
          "Read every common notation beside the color",
          "Copy the colour value or the CSS custom properties",
        ],
        faq: [
          {
            q: "Which color formats can I enter?",
            a: "HEX, rgb(), hsl(), hsv() and oklch() are all understood, together with the common CSS color names such as teal and tomato.",
          },
          {
            q: "Why does the OKLCH value have decimals?",
            a: "OKLCH uses a perceptual lightness axis, so its numbers do not line up with HSL percentages. The rounded value is safe to paste into CSS.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const color = options["color"]
    const name = options["name"]
    return {
      color: color === undefined || color.trim().length === 0 ? "#F4A261" : color,
      name: name ?? "Marigold",
    }
  },
})
