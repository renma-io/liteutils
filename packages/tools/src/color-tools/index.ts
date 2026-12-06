import { B, defineCompute } from "@liteutils/toolkit"
import {
  colorOf,
  contrastRatio,
  formatHex,
  formatHsl,
  formatHsv,
  formatOklch,
  formatRgb,
  parseColor,
  toHsl,
  trimNumber,
} from "../_shared/color.ts"
import { meta } from "./meta.ts"

const notice = (title: string, body: string) => ({
  blocks: [B.notice("error", title, body)],
})

export default defineCompute(meta, {
  compute: (values) => {
    const color = parseColor(values.color)
    if (color === undefined) {
      return notice(
        "That color could not be read.",
        "Use a HEX, RGB, HSL, HSV or OKLCH value, or a common CSS color name.",
      )
    }
    const label = values.name.trim()
    const hex = formatHex(color)
    const rgb = formatRgb(color)
    const hsl = formatHsl(color)
    const hsv = formatHsv(color)
    const oklch = formatOklch(color)
    const alpha = `${trimNumber(color.a * 100, 1)}%`
    const hslChannels = toHsl(color)
    const css = [
      ":root {",
      `  --color: ${hex};`,
      `  --color-rgb: ${Math.round(color.r)} ${Math.round(color.g)} ${Math.round(color.b)};`,
      `  --color-hsl: ${Math.round(hslChannels.h)} ${Math.round(hslChannels.s * 100)}% ${Math.round(hslChannels.l * 100)}%;`,
      "}",
    ].join("\n")
    const onWhite = trimNumber(contrastRatio(color, colorOf(255, 255, 255)), 2)
    const onBlack = trimNumber(contrastRatio(color, colorOf(0, 0, 0)), 2)

    return {
      primaryText: hex,
      blocks: [
        B.swatches([{ value: hex, label: label.length > 0 ? label : "Color" }]),
        B.table(
          [{ label: "Format" }, { label: "Value", align: "end" }],
          [
            ["HEX", hex],
            ["RGB", rgb],
            ["HSL", hsl],
            ["HSV", hsv],
            ["OKLCH", oklch],
            ["Alpha", alpha],
          ],
        ),
        B.code("css", css, { fileName: "color.css" }),
        B.stats([
          ["Contrast on white", `${onWhite}:1`],
          ["Contrast on black", `${onBlack}:1`],
        ]),
      ],
    }
  },
})
