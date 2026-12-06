import { B, defineCompute } from "@liteutils/toolkit"
import {
  colorOf,
  formatHex,
  mixColors,
  parseColor,
  rotateHue,
  type RgbaColor,
} from "../_shared/color.ts"
import { meta } from "./meta.ts"

type Harmony = "complementary" | "analogous" | "triadic" | "tetradic"

interface Swatch {
  readonly label: string
  readonly color: RgbaColor
}

const harmonyColors = (base: RgbaColor, harmony: Harmony): ReadonlyArray<Swatch> => {
  switch (harmony) {
    case "analogous":
      return [
        { label: "Base", color: base },
        { label: "Analog -30", color: rotateHue(base, -30) },
        { label: "Analog +30", color: rotateHue(base, 30) },
      ]
    case "triadic":
      return [
        { label: "Base", color: base },
        { label: "Triad +120", color: rotateHue(base, 120) },
        { label: "Triad +240", color: rotateHue(base, 240) },
      ]
    case "tetradic":
      return [
        { label: "Base", color: base },
        { label: "Tetrad +90", color: rotateHue(base, 90) },
        { label: "Tetrad +180", color: rotateHue(base, 180) },
        { label: "Tetrad +270", color: rotateHue(base, 270) },
      ]
    default:
      return [
        { label: "Base", color: base },
        { label: "Complement", color: rotateHue(base, 180) },
      ]
  }
}

const variableName = (label: string): string =>
  `--palette-${label
    .toLowerCase()
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-|-$/gu, "")}`

const swatches = (entries: ReadonlyArray<Swatch>) =>
  B.swatches(entries.map((entry) => ({ value: formatHex(entry.color), label: entry.label })))

export default defineCompute(meta, {
  compute: (values) => {
    const base = parseColor(values.base)
    if (base === undefined) {
      return {
        blocks: [
          B.notice(
            "error",
            "That base color could not be read.",
            "Use a HEX, RGB, HSL, HSV or OKLCH value, or a common CSS color name.",
          ),
        ],
      }
    }
    const steps = Math.round(values.steps)
    const harmony = harmonyColors(base, values.harmony)
    const shades = Array.from({ length: steps }, (_, index) => ({
      label: `Shade ${index + 1}`,
      color: mixColors(base, colorOf(0, 0, 0), (index + 1) / (steps + 1)),
    }))
    const tints = Array.from({ length: steps }, (_, index) => ({
      label: `Tint ${index + 1}`,
      color: mixColors(base, colorOf(255, 255, 255), (index + 1) / (steps + 1)),
    }))
    const all = [...harmony, ...shades, ...tints]
    const css = [
      ":root {",
      ...all.map((entry) => `  ${variableName(entry.label)}: ${formatHex(entry.color)};`),
      "}",
    ].join("\n")

    return {
      primaryText: css,
      blocks: [
        swatches(harmony),
        swatches(shades),
        swatches(tints),
        B.code("css", css, { fileName: "palette.css" }),
      ],
    }
  },
})
