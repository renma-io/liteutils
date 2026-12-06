import { B, defineCompute } from "@liteutils/toolkit"
import { formatHex, parseColor, trimNumber, type RgbaColor } from "../_shared/color.ts"
import { meta } from "./meta.ts"

const colorOf = (value: string, fallback: string): RgbaColor =>
  parseColor(value) ?? parseColor(fallback) ?? { r: 17, g: 17, b: 17, a: 1 }

const cssColor = (color: RgbaColor): string => {
  if (color.a >= 0.999) return formatHex(color)
  return `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${trimNumber(color.a, 3)})`
}

export default defineCompute(meta, {
  compute: (values) => {
    const size = Math.min(200, Math.max(2, values.size))
    const foreground = colorOf(values.foreground, "#111111")
    const background = colorOf(values.background, "#F4F0E8")
    const fg = cssColor(foreground)
    const bg = cssColor(background)
    const line = Math.max(1, size / 12)
    const dot = Math.max(0.75, size / 8)
    const stripe = Math.max(1, size / 4)
    const sizeText = `${trimNumber(size, 2)}px`
    let image: string
    let backgroundSize: string
    let label: string

    switch (values.pattern) {
      case "grid":
        label = "Grid"
        image = `linear-gradient(to right, ${fg} ${trimNumber(line, 2)}px, transparent ${trimNumber(line, 2)}px), linear-gradient(to bottom, ${fg} ${trimNumber(line, 2)}px, transparent ${trimNumber(line, 2)}px)`
        backgroundSize = `${sizeText} ${sizeText}`
        break
      case "stripes":
        label = "Stripes"
        image = `repeating-linear-gradient(45deg, ${fg} 0 ${trimNumber(stripe, 2)}px, ${bg} ${trimNumber(stripe, 2)}px ${sizeText})`
        backgroundSize = `${sizeText} ${sizeText}`
        break
      case "checkerboard":
        label = "Checkerboard"
        image = `conic-gradient(${fg} 25%, ${bg} 0 50%, ${fg} 0 75%, ${bg} 0)`
        backgroundSize = `${trimNumber(size, 2)}px ${trimNumber(size, 2)}px`
        break
      case "crosshatch":
        label = "Crosshatch"
        image = `repeating-linear-gradient(45deg, ${fg} 0 ${trimNumber(line, 2)}px, transparent ${trimNumber(line, 2)}px ${sizeText}), repeating-linear-gradient(-45deg, ${fg} 0 ${trimNumber(line, 2)}px, transparent ${trimNumber(line, 2)}px ${sizeText})`
        backgroundSize = `${sizeText} ${sizeText}`
        break
      default:
        label = "Dots"
        image = `radial-gradient(${fg} ${trimNumber(dot, 2)}px, transparent ${trimNumber(dot, 2)}px)`
        backgroundSize = `${sizeText} ${sizeText}`
    }

    const css = [
      `${label} · ${sizeText} · ${fg} on ${bg}`,
      "",
      "CSS",
      ".pattern {",
      `  background-color: ${bg};`,
      `  background-image: ${image};`,
      `  background-size: ${backgroundSize};`,
      "}",
      "",
      "Preview",
      ".pattern-preview {",
      "  width: 100%;",
      "  min-height: 180px;",
      `  background-color: ${bg};`,
      `  background-image: ${image};`,
      `  background-size: ${backgroundSize};`,
      "}",
    ].join("\n")

    return {
      primaryText: css,
      blocks: [
        B.code("css", css, { fileName: "pattern.css" }),
        B.swatches([
          { value: fg, label: "Ink" },
          { value: bg, label: "Paper" },
        ]),
        B.stats([
          ["Pattern", label],
          ["Tile", sizeText],
          ["Ink", fg],
          ["Paper", bg],
        ]),
      ],
    }
  },
})
