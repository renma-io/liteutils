import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

/** Copied from the frozen legacy studio helper so decimals keep their text. */
const trim = (value: number, digits = 2): string => {
  const factor = 10 ** digits
  const rounded = Math.round(value * factor) / factor
  if (rounded === 0) return "0"
  if (Number.isInteger(rounded)) return String(rounded)
  return String(rounded).replace(/0+$/u, "").replace(/\.$/u, "")
}

interface RadiusValues {
  readonly mode: "rounded" | "organic"
  readonly unit: "px" | "%"
  readonly topLeft: number
  readonly topRight: number
  readonly bottomRight: number
  readonly bottomLeft: number
}

const radiusFor = (values: RadiusValues): string => {
  const organic = values.mode === "organic"
  if (organic) {
    return `${trim(clamp(values.topLeft, 0, 100))}% ${trim(clamp(values.topRight, 0, 100))}% ${trim(clamp(values.bottomRight, 0, 100))}% ${trim(clamp(values.bottomLeft, 0, 100))}% / ${trim(clamp(100 - values.topRight, 10, 90))}% ${trim(clamp(100 - values.bottomRight, 10, 90))}% ${trim(clamp(100 - values.bottomLeft, 10, 90))}% ${trim(clamp(100 - values.topLeft, 10, 90))}%`
  }
  const unit = values.unit === "%" ? "%" : "px"
  return `${trim(values.topLeft)}${unit} ${trim(values.topRight)}${unit} ${trim(values.bottomRight)}${unit} ${trim(values.bottomLeft)}${unit}`
}

export default defineCompute(meta, {
  compute: (values) => {
    const radius = radiusFor(values)
    const organic = values.mode === "organic"
    const primaryText = [
      `${organic ? "Organic blob" : "Rounded corners"}: ${radius}`,
      "",
      "CSS",
      `border-radius: ${radius};`,
      "",
      "Preview",
      ".radius-preview {",
      "  width: 180px;",
      "  height: 180px;",
      "  background: #A495C9;",
      `  border-radius: ${radius};`,
      "}",
    ].join("\n")

    return {
      primaryText,
      blocks: [
        B.code("css", `border-radius: ${radius};`, { fileName: "radius.css" }),
        B.stats([
          ["Mode", organic ? "Organic blob" : "Rounded corners"],
          ["Unit", organic ? "Percent" : values.unit === "%" ? "Percent" : "Pixels"],
          [
            "Corners",
            `${trim(values.topLeft)} / ${trim(values.topRight)} / ${trim(values.bottomRight)} / ${trim(values.bottomLeft)}`,
          ],
        ]),
      ],
    }
  },
})
