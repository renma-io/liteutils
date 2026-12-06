import { B, defineCompute } from "@liteutils/toolkit"
import { formatHex, formatRgb, parseColor, trimNumber, type RgbaColor } from "../_shared/color.ts"
import { meta } from "./meta.ts"

interface GradientStop {
  readonly color: RgbaColor
  readonly position: string | undefined
}

const COLOR_TOKEN_PATTERN = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|hsv|hsb|oklch)\([^)]*\)/gu

const parseColorInput = (value: string, fallback?: RgbaColor): RgbaColor | undefined => {
  const direct = parseColor(value)
  if (direct !== undefined) return direct
  const matches = value.match(COLOR_TOKEN_PATTERN) ?? []
  for (const match of matches) {
    const parsed = parseColor(match)
    if (parsed !== undefined) return parsed
  }
  return fallback
}

const formatCssColor = (color: RgbaColor): string =>
  color.a < 0.999 ? formatRgb(color) : formatHex(color)

/** Copied from the frozen studio parser: separators inside functions are kept. */
const splitTopLevel = (value: string, separators: ReadonlySet<string>): ReadonlyArray<string> => {
  const parts: Array<string> = []
  let current = ""
  let depth = 0
  let quote: string | null = null
  for (const character of value) {
    if (quote !== null) {
      current += character
      if (character === quote) quote = null
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      current += character
      continue
    }
    if (character === "(") depth += 1
    if (character === ")") depth = Math.max(0, depth - 1)
    if (depth === 0 && separators.has(character)) {
      if (current.trim().length > 0) parts.push(current.trim())
      current = ""
      continue
    }
    current += character
  }
  if (current.trim().length > 0) parts.push(current.trim())
  return parts
}

const gradientStop = (token: string): GradientStop | undefined => {
  let colorPart = token.trim()
  let position: string | undefined
  const match = /^(.*?)\s+(-?(?:\d+\.?\d*|\.\d+)(?:%|px|rem|em)?)$/iu.exec(token.trim())
  if (match !== null && match[1] !== undefined && match[2] !== undefined) {
    const candidate = parseColor(match[1].trim())
    if (candidate !== undefined) {
      colorPart = match[1].trim()
      const rawPosition = match[2].trim()
      position = /^-?(?:\d+\.?\d*|\.\d+)$/u.test(rawPosition) ? `${rawPosition}%` : rawPosition
    }
  }
  const color = parseColorInput(colorPart)
  if (color === undefined) return undefined
  return { color, position }
}

const angleText = (value: number): string => trimNumber(value, 2) + "deg"

export default defineCompute(meta, {
  compute: (values) => {
    const stops = splitTopLevel(values.colors, new Set([",", "\n", ";"])).flatMap((token) => {
      const stop = gradientStop(token)
      return stop === undefined ? [] : [stop]
    })
    if (stops.length < 2) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add at least two colors for a gradient.",
            "Use a comma, semicolon or new line between stops. A stop can include a position such as 40%.",
          ),
        ],
      }
    }

    const stopText = stops
      .map(
        (stop) =>
          `${formatCssColor(stop.color)}${stop.position === undefined ? "" : ` ${stop.position}`}`,
      )
      .join(", ")
    const angle = angleText(values.angle)
    const gradient =
      values.type === "radial"
        ? `radial-gradient(${values.shape} at ${values.position}, ${stopText})`
        : values.type === "conic"
          ? `conic-gradient(from ${angle} at ${values.position}, ${stopText})`
          : `linear-gradient(${angle}, ${stopText})`
    const primaryText = [
      gradient,
      "",
      "CSS",
      ".gradient {",
      `  background: ${gradient};`,
      "}",
      "",
      "Preview",
      ".gradient-preview {",
      "  width: 100%;",
      "  min-height: 180px;",
      `  background: ${gradient};`,
      "}",
    ].join("\n")

    return {
      primaryText,
      blocks: [
        B.swatches(
          stops.map((stop, index) => ({
            value: formatCssColor(stop.color),
            label:
              stop.position === undefined
                ? `Stop ${index + 1}`
                : `Stop ${index + 1} · ${stop.position}`,
          })),
        ),
        B.code("css", `background: ${gradient};`, { fileName: "gradient.css" }),
        B.stats([
          ["Type", values.type],
          ["Stops", String(stops.length)],
          ["Angle", values.type === "linear" || values.type === "conic" ? angle : "—"],
          ["Position", values.type === "linear" ? "—" : values.position],
        ]),
      ],
    }
  },
})
