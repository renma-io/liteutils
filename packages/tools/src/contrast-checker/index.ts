import { B, defineCompute } from "@liteutils/toolkit"
import { contrastRatio, formatHex, parseColor, trimNumber } from "../_shared/color.ts"
import { meta } from "./meta.ts"

const pass = (ratio: number, threshold: number): "good" | "bad" =>
  ratio >= threshold ? "good" : "bad"

export default defineCompute(meta, {
  compute: (values) => {
    const foreground = parseColor(values.foreground)
    const background = parseColor(values.background)
    if (foreground === undefined || background === undefined) {
      return {
        blocks: [
          B.notice(
            "error",
            "Both colors are needed.",
            "Enter a HEX, RGB, HSL, HSV or OKLCH value for the text and the background.",
          ),
        ],
      }
    }
    const ratio = contrastRatio(foreground, background)
    const value = `${trimNumber(ratio, 2)}:1`
    const normalAa = pass(ratio, 4.5)
    const normalAaa = pass(ratio, 7)
    const largeAa = pass(ratio, 3)
    const largeAaa = pass(ratio, 4.5)
    const uiAa = pass(ratio, 3)

    return {
      primaryText: value,
      blocks: [
        B.metric("Contrast ratio", value, {
          caption: "WCAG 2.1 relative luminance in sRGB",
          tone: ratio >= 4.5 ? "good" : ratio >= 3 ? "warn" : "bad",
        }),
        B.swatches([
          { value: formatHex(foreground), label: "Text" },
          { value: formatHex(background), label: "Background" },
        ]),
        B.stats([
          {
            label: "Normal text AA",
            value: normalAa === "good" ? "Pass" : "Fail",
            caption: "needs 4.5:1",
            tone: normalAa,
          },
          {
            label: "Normal text AAA",
            value: normalAaa === "good" ? "Pass" : "Fail",
            caption: "needs 7:1",
            tone: normalAaa,
          },
          {
            label: "Large text AA",
            value: largeAa === "good" ? "Pass" : "Fail",
            caption: "needs 3:1",
            tone: largeAa,
          },
          {
            label: "Large text AAA",
            value: largeAaa === "good" ? "Pass" : "Fail",
            caption: "needs 4.5:1",
            tone: largeAaa,
          },
          {
            label: "Controls and graphics AA",
            value: uiAa === "good" ? "Pass" : "Fail",
            caption: "needs 3:1",
            tone: uiAa,
          },
        ]),
      ],
    }
  },
})
