import { F, defineMeta } from "@liteutils/toolkit"

const colorOption = (value: string | undefined, fallback: string): string => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/iu.exec(value?.trim() ?? "")
  const digits = match?.[1]
  if (digits === undefined) return fallback
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return `#${full.toUpperCase()}`
}

/**
 * Replaces the frozen Pattern Sheet page. The pattern id, tile size, ink and
 * paper colours keep their old ids, defaults and 2–200 px range.
 */
export const meta = defineMeta({
  id: "css-pattern-generator",
  kind: "compute",
  layout: "form",
  icon: "palette",
  output: "css",
  fields: {
    pattern: F.choice(
      "Pattern",
      "dots",
      [
        ["dots", "Dots"],
        ["grid", "Grid"],
        ["stripes", "Stripes"],
        ["checkerboard", "Checkerboard"],
        ["crosshatch", "Crosshatch"],
      ],
      { control: "segmented" },
    ),
    size: F.number("Tile size", 12, { min: 2, max: 200, step: 1, unit: "px" }),
    foreground: F.color("Ink", "#111111"),
    background: F.color("Paper", "#F4F0E8"),
  },
  presets: [
    {
      slug: "css-pattern-generator",
      name: "CSS Pattern Generator",
      description: "Build a tileable CSS background pattern from dots, grid, stripes or hatching.",
      category: "design",
      alsoIn: ["developer"],
      keywords: ["css pattern", "background pattern", "repeating gradient", "polka dot css"],
      copy: {
        example: "dots · 12px · #111111 on #F4F0E8",
        howTo: [
          "Choose a pattern and tile size",
          "Set the ink and paper colours",
          "Copy the background declaration into your stylesheet",
        ],
        faq: [
          {
            q: "How is the pattern drawn?",
            a: "Each pattern is a CSS gradient (or two) with a matching background-size. It needs no image file and repeats at any size.",
          },
          {
            q: "Can I use it in dark mode?",
            a: "Yes. Swap the ink and paper colours, or define the two values as CSS custom properties in your own stylesheet.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const parsedSize = Number.parseFloat(options["size"] ?? "")
    return {
      pattern: (() => {
        const pattern = (options["pattern"] ?? "dots").toLowerCase()
        return pattern === "grid" ||
          pattern === "stripes" ||
          pattern === "checkerboard" ||
          pattern === "crosshatch"
          ? pattern
          : "dots"
      })(),
      size: Number.isFinite(parsedSize) ? Math.min(200, Math.max(2, parsedSize)) : 12,
      foreground: colorOption(options["foreground"], "#111111"),
      background: colorOption(options["background"], "#F4F0E8"),
    }
  },
})
