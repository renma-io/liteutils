import type { ToolRunInput } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import {
  clamp,
  defineGeneratorTool,
  defineTool,
  fail,
  formatBytes,
  makeFile,
  optionBoolean,
  optionString,
  round,
} from "./core.ts"

/* --------------------------------------------------------------------------
 * Small shared helpers
 * ----------------------------------------------------------------------- */

const trim = (value: number, digits = 2): string => {
  const rounded = round(value, digits)
  if (rounded === 0) return "0"
  if (Number.isInteger(rounded)) return String(rounded)
  return String(rounded).replace(/0+$/, "").replace(/\.$/, "")
}

const firstString = (input: ToolRunInput, keys: ReadonlyArray<string>, fallback = ""): string => {
  for (const key of keys) {
    const value = input.options[key]
    if (typeof value === "string" && value.trim().length > 0) return value
    if (typeof value === "number" || typeof value === "boolean") return String(value)
  }
  return fallback
}

const firstNumber = (
  input: ToolRunInput,
  keys: ReadonlyArray<string>,
  fallback: number,
): number => {
  for (const key of keys) {
    const raw = input.options[key]
    const value =
      typeof raw === "number" ? raw : typeof raw === "string" ? Number.parseFloat(raw) : Number.NaN
    if (Number.isFinite(value)) return value
  }
  return fallback
}

const textOf = (input: ToolRunInput): string => {
  if (input.text.trim().length > 0) return input.text
  return optionString(input, "text", "")
}

const splitTopLevel = (value: string, separators: ReadonlySet<string>): string[] => {
  const parts: string[] = []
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

/* --------------------------------------------------------------------------
 * Color conversion
 * ----------------------------------------------------------------------- */

interface RgbaColor {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

const colorOf = (r: number, g: number, b: number, a = 1): RgbaColor => ({
  r: clamp(r, 0, 255),
  g: clamp(g, 0, 255),
  b: clamp(b, 0, 255),
  a: clamp(a, 0, 1),
})

const NAMED_COLORS: Readonly<Record<string, string>> = {
  transparent: "#00000000",
  black: "#000000",
  white: "#FFFFFF",
  red: "#FF0000",
  lime: "#00FF00",
  green: "#008000",
  blue: "#0000FF",
  yellow: "#FFFF00",
  cyan: "#00FFFF",
  aqua: "#00FFFF",
  magenta: "#FF00FF",
  fuchsia: "#FF00FF",
  silver: "#C0C0C0",
  gray: "#808080",
  grey: "#808080",
  maroon: "#800000",
  olive: "#808000",
  navy: "#000080",
  teal: "#008080",
  purple: "#800080",
  orange: "#FFA500",
  pink: "#FFC0CB",
  brown: "#A52A2A",
  gold: "#FFD700",
  indigo: "#4B0082",
  violet: "#EE82EE",
  rebeccapurple: "#663399",
}

interface FunctionParts {
  readonly values: ReadonlyArray<string>
  readonly alpha: string | undefined
}

const functionParts = (inner: string): FunctionParts => {
  const slash = inner.indexOf("/")
  const main = (slash === -1 ? inner : inner.slice(0, slash)).trim()
  const alpha = slash === -1 ? undefined : inner.slice(slash + 1).trim()
  const values = main.includes(",")
    ? main.split(",").map((part) => part.trim())
    : main.split(/\s+/).filter((part) => part.length > 0)
  if (alpha === undefined && values.length === 4 && main.includes(",")) {
    return { values: values.slice(0, 3), alpha: values[3] }
  }
  return { values, alpha }
}

const parseAlpha = (value: string | undefined, fallback = 1): number => {
  if (value === undefined || value.trim().length === 0) return fallback
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed)) return fallback
  return clamp(value.trim().endsWith("%") ? parsed / 100 : parsed, 0, 1)
}

const parseRgbChannel = (value: string): number => {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed)) return Number.NaN
  return value.trim().endsWith("%") ? (parsed / 100) * 255 : parsed
}

const parseUnitFraction = (value: string): number => {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed)) return Number.NaN
  if (value.trim().endsWith("%")) return parsed / 100
  return Math.abs(parsed) > 1 ? parsed / 100 : parsed
}

const parseAngle = (value: string): number => {
  const parsed = Number.parseFloat(value)
  if (!Number.isFinite(parsed)) return Number.NaN
  const unit = value.trim().toLowerCase()
  if (unit.endsWith("rad")) return (parsed * 180) / Math.PI
  if (unit.endsWith("grad")) return parsed * 0.9
  if (unit.endsWith("turn")) return parsed * 360
  return parsed
}

const fromHsl = (hue: number, saturation: number, lightness: number, alpha = 1): RgbaColor => {
  const h = (((hue % 360) + 360) % 360) / 360
  const s = clamp(saturation, 0, 1)
  const l = clamp(lightness, 0, 1)
  if (s === 0) {
    const value = l * 255
    return colorOf(value, value, value, alpha)
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const channel = (offset: number): number => {
    let t = h + offset
    if (t < 0) t += 1
    if (t > 1) t -= 1
    if (t < 1 / 6) return p + (q - p) * 6 * t
    if (t < 1 / 2) return q
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6
    return p
  }
  return colorOf(channel(1 / 3) * 255, channel(0) * 255, channel(-1 / 3) * 255, alpha)
}

const fromHsv = (hue: number, saturation: number, value: number, alpha = 1): RgbaColor => {
  const h = (((hue % 360) + 360) % 360) / 60
  const s = clamp(saturation, 0, 1)
  const v = clamp(value, 0, 1)
  const c = v * s
  const x = c * (1 - Math.abs((h % 2) - 1))
  const m = v - c
  const sector = Math.floor(h) % 6
  const [r, g, b] =
    sector === 0
      ? [c, x, 0]
      : sector === 1
        ? [x, c, 0]
        : sector === 2
          ? [0, c, x]
          : sector === 3
            ? [0, x, c]
            : sector === 4
              ? [x, 0, c]
              : [c, 0, x]
  return colorOf((r + m) * 255, (g + m) * 255, (b + m) * 255, alpha)
}

const linearToSrgb = (value: number): number =>
  value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055

const srgbToLinear = (value: number): number => {
  const channel = clamp(value, 0, 255) / 255
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

const fromOklch = (lightness: number, chroma: number, hue: number, alpha = 1): RgbaColor => {
  const radians = (hue * Math.PI) / 180
  const a = chroma * Math.cos(radians)
  const b = chroma * Math.sin(radians)
  const lPrime = lightness + 0.3963377774 * a + 0.2158037573 * b
  const mPrime = lightness - 0.1055613458 * a - 0.0638541728 * b
  const sPrime = lightness - 0.0894841775 * a - 1.291485548 * b
  const l = lPrime ** 3
  const m = mPrime ** 3
  const s = sPrime ** 3
  const linearRed = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s
  const linearGreen = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s
  const linearBlue = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s
  return colorOf(
    linearToSrgb(linearRed) * 255,
    linearToSrgb(linearGreen) * 255,
    linearToSrgb(linearBlue) * 255,
    alpha,
  )
}

const parseHex = (value: string): RgbaColor | undefined => {
  const hex = value.trim().replace(/^#/, "")
  if (!/^[0-9a-f]+$/i.test(hex)) return undefined
  const expand = (part: string): number => {
    const full = part.length === 1 ? `${part}${part}` : part
    return Number.parseInt(full, 16)
  }
  if (hex.length === 3 || hex.length === 4) {
    const r = expand(hex.slice(0, 1))
    const g = expand(hex.slice(1, 2))
    const b = expand(hex.slice(2, 3))
    const a = hex.length === 4 ? expand(hex.slice(3, 4)) : 255
    return colorOf(r, g, b, a / 255)
  }
  if (hex.length === 6 || hex.length === 8) {
    const r = expand(hex.slice(0, 2))
    const g = expand(hex.slice(2, 4))
    const b = expand(hex.slice(4, 6))
    const a = hex.length === 8 ? expand(hex.slice(6, 8)) : 255
    return colorOf(r, g, b, a / 255)
  }
  return undefined
}

const parseColor = (value: string): RgbaColor | undefined => {
  const input = value.trim()
  if (input.length === 0) return undefined
  const named = NAMED_COLORS[input.toLowerCase()]
  if (named !== undefined) return parseHex(named)
  if (input.startsWith("#") || /^[0-9a-f]{3,8}$/i.test(input)) return parseHex(input)

  const call = /^([a-z]+)\(([\s\S]*)\)$/i.exec(input)
  if (call === null) return undefined
  const name = (call[1] ?? "").toLowerCase()
  const parts = functionParts(call[2] ?? "")
  const alpha = parseAlpha(parts.alpha)
  const channel = (index: number): string => parts.values[index] ?? ""

  if (name === "rgb" || name === "rgba") {
    const r = parseRgbChannel(channel(0))
    const g = parseRgbChannel(channel(1))
    const b = parseRgbChannel(channel(2))
    if (![r, g, b].every(Number.isFinite)) return undefined
    return colorOf(r, g, b, alpha)
  }

  if (name === "hsl" || name === "hsla") {
    const h = parseAngle(channel(0))
    const s = parseUnitFraction(channel(1))
    const l = parseUnitFraction(channel(2))
    if (![h, s, l].every(Number.isFinite)) return undefined
    return fromHsl(h, s, l, alpha)
  }

  if (name === "hsv" || name === "hsb") {
    const h = parseAngle(channel(0))
    const s = parseUnitFraction(channel(1))
    const v = parseUnitFraction(channel(2))
    if (![h, s, v].every(Number.isFinite)) return undefined
    return fromHsv(h, s, v, alpha)
  }

  if (name === "oklch") {
    const lRaw = channel(0)
    const cRaw = channel(1)
    const h = parseAngle(channel(2))
    const l = parseUnitFraction(lRaw)
    const c = cRaw.trim().endsWith("%")
      ? (Number.parseFloat(cRaw) / 100) * 0.4
      : Number.parseFloat(cRaw)
    if (![l, c, h].every(Number.isFinite)) return undefined
    return fromOklch(l, c, h, alpha)
  }

  return undefined
}

const COLOR_TOKEN_PATTERN = /#[0-9a-fA-F]{3,8}\b|(?:rgba?|hsla?|hsv|hsb|oklch)\([^)]*\)/g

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

const parseColorList = (value: string): ReadonlyArray<RgbaColor> => {
  const matches = value.match(COLOR_TOKEN_PATTERN) ?? []
  if (matches.length > 0) {
    return matches.flatMap((match) => {
      const parsed = parseColor(match)
      return parsed === undefined ? [] : [parsed]
    })
  }
  return splitTopLevel(value, new Set([",", "\n", ";", "/", " "])).flatMap((token) => {
    const parsed = parseColor(token)
    return parsed === undefined ? [] : [parsed]
  })
}

const toHsl = (
  color: RgbaColor,
): { readonly h: number; readonly s: number; readonly l: number } => {
  const r = color.r / 255
  const g = color.g / 255
  const b = color.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const l = (max + min) / 2
  if (delta === 0) return { h: 0, s: 0, l }
  const s = delta / (1 - Math.abs(2 * l - 1))
  let h: number
  if (max === r) h = ((g - b) / delta) % 6
  else if (max === g) h = (b - r) / delta + 2
  else h = (r - g) / delta + 4
  h *= 60
  if (h < 0) h += 360
  return { h, s, l }
}

const toHsv = (
  color: RgbaColor,
): { readonly h: number; readonly s: number; readonly v: number } => {
  const r = color.r / 255
  const g = color.g / 255
  const b = color.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const h = toHsl(color).h
  return { h, s: max === 0 ? 0 : delta / max, v: max }
}

const toOklch = (
  color: RgbaColor,
): { readonly l: number; readonly c: number; readonly h: number } => {
  const r = srgbToLinear(color.r)
  const g = srgbToLinear(color.g)
  const b = srgbToLinear(color.b)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const lightness = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bAxis = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  const chroma = Math.hypot(a, bAxis)
  const hue = ((Math.atan2(bAxis, a) * 180) / Math.PI + 360) % 360
  return { l: lightness, c: chroma, h: hue }
}

const hexChannel = (value: number): string =>
  Math.round(clamp(value, 0, 255))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase()

const formatHex = (color: RgbaColor, withAlpha = true): string => {
  const base = `#${hexChannel(color.r)}${hexChannel(color.g)}${hexChannel(color.b)}`
  return withAlpha && color.a < 0.999 ? `${base}${hexChannel(color.a * 255)}` : base
}

const formatRgb = (color: RgbaColor): string =>
  color.a < 0.999
    ? `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${trim(color.a, 3)})`
    : `rgb(${Math.round(color.r)},${Math.round(color.g)},${Math.round(color.b)})`

const formatCssColor = (color: RgbaColor): string =>
  color.a < 0.999 ? formatRgb(color) : formatHex(color)

const formatHsl = (color: RgbaColor): string => {
  const hsl = toHsl(color)
  return `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s * 100)}%, ${Math.round(hsl.l * 100)}%)`
}

const formatHsv = (color: RgbaColor): string => {
  const hsv = toHsv(color)
  return `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%)`
}

const formatOklch = (color: RgbaColor): string => {
  const oklch = toOklch(color)
  return `oklch(${trim(oklch.l, 3)} ${trim(oklch.c, 3)} ${trim(oklch.h, 1)})`
}

const mixColors = (from: RgbaColor, to: RgbaColor, amount: number): RgbaColor => {
  const t = clamp(amount, 0, 1)
  return colorOf(
    from.r + (to.r - from.r) * t,
    from.g + (to.g - from.g) * t,
    from.b + (to.b - from.b) * t,
    from.a + (to.a - from.a) * t,
  )
}

const rotateHue = (color: RgbaColor, degrees: number): RgbaColor => {
  const hsl = toHsl(color)
  return fromHsl(hsl.h + degrees, hsl.s, hsl.l, color.a)
}

const luminance = (color: RgbaColor): number => {
  const channels = [color.r, color.g, color.b].map(srgbToLinear)
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0)
}

const over = (foreground: RgbaColor, background: RgbaColor): RgbaColor => {
  const source = clamp(foreground.a, 0, 1)
  const destination = clamp(background.a, 0, 1)
  const alpha = source + destination * (1 - source)
  if (alpha === 0) return colorOf(0, 0, 0, 0)
  return colorOf(
    (foreground.r * source + background.r * destination * (1 - source)) / alpha,
    (foreground.g * source + background.g * destination * (1 - source)) / alpha,
    (foreground.b * source + background.b * destination * (1 - source)) / alpha,
    alpha,
  )
}

const contrastRatio = (foreground: RgbaColor, background: RgbaColor): number => {
  const backdrop = background.a < 0.999 ? over(background, colorOf(255, 255, 255)) : background
  const front = over(foreground, backdrop)
  const light = Math.max(luminance(front), luminance(backdrop))
  const dark = Math.min(luminance(front), luminance(backdrop))
  return (light + 0.05) / (dark + 0.05)
}

const passLabel = (ratio: number, threshold: number): string =>
  ratio >= threshold ? "pass" : "fail"

/* --------------------------------------------------------------------------
 * Color Pick
 * ----------------------------------------------------------------------- */

const colorTools = defineGeneratorTool("color-tools", (input) => {
  const raw = textOf(input)
  const candidate =
    raw.trim().length > 0 ? raw : firstString(input, ["color", "hex", "value"], "#F4A261")
  const color = parseColorInput(candidate, parseColor("#F4A261"))
  if (color === undefined) return fail("Enter a HEX, RGB, HSL, HSV, or OKLCH color.")
  const label = firstString(input, ["name", "label"], "").trim()
  const hsl = toHsl(color)
  return [
    label.length > 0 ? `${label} · ${formatHex(color)}` : `Color ${formatHex(color)}`,
    "",
    `HEX     ${formatHex(color)}`,
    `RGB     ${formatRgb(color)}`,
    `HSL     ${formatHsl(color)}`,
    `HSV     ${formatHsv(color)}`,
    `OKLCH   ${formatOklch(color)}`,
    `Alpha   ${trim(color.a * 100, 1)}%`,
    "",
    "CSS",
    ":root {",
    `  --color: ${formatHex(color)};`,
    `  --color-rgb: ${Math.round(color.r)} ${Math.round(color.g)} ${Math.round(color.b)};`,
    `  --color-hsl: ${Math.round(hsl.h)} ${Math.round(hsl.s * 100)}% ${Math.round(hsl.l * 100)}%;`,
    "}",
    "",
    `Contrast on white: ${trim(contrastRatio(color, colorOf(255, 255, 255)), 2)}:1`,
    `Contrast on black: ${trim(contrastRatio(color, colorOf(0, 0, 0)), 2)}:1`,
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * Contrast Check
 * ----------------------------------------------------------------------- */

const contrastChecker = defineGeneratorTool("contrast-checker", (input) => {
  const foregroundRaw = firstString(
    input,
    ["foreground", "text", "fg", "colorA", "front"],
    "#111111",
  )
  const backgroundRaw = firstString(input, ["background", "bg", "colorB", "back"], "#F4F0E8")
  const combined = textOf(input)
  const split = combined.includes(" on ") ? combined.split(" on ") : []
  const textColors = combined.trim().length > 0 ? parseColorList(combined) : []
  const foreground = parseColorInput(
    split[0] ??
      (textColors.length > 0 ? formatHex(textColors[0] ?? colorOf(0, 0, 0)) : foregroundRaw),
    parseColor("#111111"),
  )
  const background = parseColorInput(
    split[1] ??
      (textColors.length > 1 ? formatHex(textColors[1] ?? colorOf(255, 255, 255)) : backgroundRaw),
    parseColor("#F4F0E8"),
  )
  if (foreground === undefined || background === undefined) {
    return fail("Enter both text and background colors.")
  }
  const ratio = contrastRatio(foreground, background)
  const normalAa = passLabel(ratio, 4.5)
  const normalAaa = passLabel(ratio, 7)
  const largeAa = passLabel(ratio, 3)
  const largeAaa = passLabel(ratio, 4.5)
  const ui = passLabel(ratio, 3)
  return [
    `${formatHex(foreground)} on ${formatHex(background)}`,
    `Contrast ${trim(ratio, 2)}:1`,
    "",
    "Normal text",
    `  AA  ${normalAa.toUpperCase()}  (needs 4.5:1)`,
    `  AAA ${normalAaa.toUpperCase()}  (needs 7:1)`,
    "Large text (18pt / 14pt bold)",
    `  AA  ${largeAa.toUpperCase()}  (needs 3:1)`,
    `  AAA ${largeAaa.toUpperCase()}  (needs 4.5:1)`,
    "UI components and graphics",
    `  AA  ${ui.toUpperCase()}  (needs 3:1)`,
    "",
    "WCAG 2.1 · relative luminance in sRGB",
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * Palette Mix
 * ----------------------------------------------------------------------- */

const PALETTE_HARMONIES = ["complementary", "analogous", "triadic", "tetradic"] as const
type PaletteHarmony = (typeof PALETTE_HARMONIES)[number]

const harmonyColors = (
  base: RgbaColor,
  harmony: PaletteHarmony,
): ReadonlyArray<{ readonly label: string; readonly color: RgbaColor }> => {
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

const paletteGenerator = defineGeneratorTool("palette-generator", (input) => {
  const raw = textOf(input)
  const candidate =
    raw.trim().length > 0 ? raw : firstString(input, ["base", "color", "hex"], "#F4A261")
  const base = parseColorInput(candidate, parseColor("#F4A261"))
  if (base === undefined) return fail("Enter a base color as HEX, RGB, HSL, or OKLCH.")
  const harmonyRaw = firstString(input, ["harmony", "mode"], "complementary").toLowerCase()
  const harmony = PALETTE_HARMONIES.includes(harmonyRaw as PaletteHarmony)
    ? (harmonyRaw as PaletteHarmony)
    : "complementary"
  const steps = Math.round(clamp(firstNumber(input, ["steps", "count", "shades"], 5), 1, 12))
  const harmonySet = harmonyColors(base, harmony)
  const shades = Array.from({ length: steps }, (_, index) => ({
    label: `Shade ${index + 1}`,
    color: mixColors(base, colorOf(0, 0, 0), (index + 1) / (steps + 1)),
  }))
  const tints = Array.from({ length: steps }, (_, index) => ({
    label: `Tint ${index + 1}`,
    color: mixColors(base, colorOf(255, 255, 255), (index + 1) / (steps + 1)),
  }))
  const swatch = (color: RgbaColor): string => `${"█".repeat(4)} ${formatHex(color)}`
  const variableName = (label: string): string =>
    `--palette-${label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}`
  return [
    `${formatHex(base)} · ${harmony} harmony`,
    "",
    "Harmony",
    ...harmonySet.map((entry) => `  ${entry.label.padEnd(12)} ${swatch(entry.color)}`),
    "",
    "Shades",
    ...shades.map((entry) => `  ${entry.label.padEnd(12)} ${swatch(entry.color)}`),
    "",
    "Tints",
    ...tints.map((entry) => `  ${entry.label.padEnd(12)} ${swatch(entry.color)}`),
    "",
    "CSS variables",
    ":root {",
    ...[...harmonySet, ...shades, ...tints].map(
      (entry) => `  ${variableName(entry.label)}: ${formatHex(entry.color)};`,
    ),
    "}",
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * Gradient Sheet
 * ----------------------------------------------------------------------- */

interface GradientStop {
  readonly color: RgbaColor
  readonly position: string | undefined
}

const gradientStop = (token: string): GradientStop | undefined => {
  let colorPart = token.trim()
  let position: string | undefined
  const match = /^(.*?)\s+(-?(?:\d+\.?\d*|\.\d+)(?:%|px|rem|em)?)$/i.exec(token.trim())
  if (match !== null && match[1] !== undefined && match[2] !== undefined) {
    const candidate = parseColor(match[1].trim())
    if (candidate !== undefined) {
      colorPart = match[1].trim()
      const rawPosition = match[2].trim()
      position = /^-?(?:\d+\.?\d*|\.\d+)$/.test(rawPosition) ? `${rawPosition}%` : rawPosition
    }
  }
  const color = parseColorInput(colorPart)
  if (color === undefined) return undefined
  return { color, position }
}

const angleText = (value: string): string => {
  const trimmedValue = value.trim()
  if (/^-?(?:\d+\.?\d*|\.\d+)(?:deg|rad|grad|turn)$/i.test(trimmedValue)) return trimmedValue
  const parsed = Number.parseFloat(trimmedValue)
  return `${trim(Number.isFinite(parsed) ? parsed : 135, 2)}deg`
}

const gradientGenerator = defineGeneratorTool("gradient-generator", (input) => {
  const type = firstString(input, ["type", "gradientType"], "linear").toLowerCase()
  const angle = angleText(firstString(input, ["angle", "degrees"], "135"))
  const shape = firstString(input, ["shape", "radialShape"], "circle").toLowerCase()
  const position = firstString(input, ["position", "at"], "center")
  const rawColors =
    textOf(input).trim().length > 0
      ? textOf(input)
      : firstString(input, ["colors", "stops", "colorsAndStops"], "#F4A261, #E76F51")
  const stops = splitTopLevel(rawColors, new Set([",", "\n", ";"])).flatMap((token) => {
    const stop = gradientStop(token)
    return stop === undefined ? [] : [stop]
  })
  if (stops.length < 2) return fail("Add at least two colors for a gradient.")
  const stopText = stops
    .map(
      (stop) =>
        `${formatCssColor(stop.color)}${stop.position === undefined ? "" : ` ${stop.position}`}`,
    )
    .join(", ")
  const gradient =
    type === "radial"
      ? `radial-gradient(${shape} at ${position}, ${stopText})`
      : type === "conic"
        ? `conic-gradient(from ${angle} at ${position}, ${stopText})`
        : `linear-gradient(${angle}, ${stopText})`
  return [
    gradient,
    "",
    "CSS",
    `.gradient {`,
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
})

/* --------------------------------------------------------------------------
 * Shadow Sheet
 * ----------------------------------------------------------------------- */

const cssShadow = defineGeneratorTool("css-shadow", (input) => {
  const raw =
    textOf(input).trim().length > 0
      ? textOf(input)
      : firstString(
          input,
          ["shadows", "layers", "value"],
          "0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18)",
        )
  const inset = optionBoolean(input, "inset", false)
  const layers = splitTopLevel(raw, new Set([",", "\n", ";"])).map((layer) => {
    const clean = layer.replace(/\s+/g, " ").trim()
    if (clean.toLowerCase() === "none") return clean
    return inset && !/\binset\b/i.test(clean) ? `inset ${clean}` : clean
  })
  if (layers.length === 0) return fail("Add at least one box-shadow layer.")
  const shadow = layers.join(", ")
  return [
    `${layers.length} layer${layers.length === 1 ? "" : "s"}${inset ? " · inset" : ""}`,
    "",
    "CSS",
    `box-shadow: ${shadow};`,
    "",
    "Preview",
    ".shadow-preview {",
    "  width: 180px;",
    "  height: 120px;",
    "  border-radius: 16px;",
    "  background: #F4F0E8;",
    `  box-shadow: ${shadow};`,
    "}",
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * Corner Rounder
 * ----------------------------------------------------------------------- */

const cornerValue = (input: ToolRunInput, keys: ReadonlyArray<string>, fallback: number): number =>
  clamp(firstNumber(input, keys, fallback), 0, 500)

const borderRadius = defineGeneratorTool("border-radius", (input) => {
  const tl = cornerValue(input, ["topLeft", "tl"], 12)
  const tr = cornerValue(input, ["topRight", "tr"], 4)
  const br = cornerValue(input, ["bottomRight", "br"], 12)
  const bl = cornerValue(input, ["bottomLeft", "bl"], 4)
  const mode = firstString(input, ["mode"], "rounded").toLowerCase()
  const unit = firstString(input, ["unit"], "px").toLowerCase() === "%" ? "%" : "px"
  const organic = mode.includes("organic") || mode.includes("blob")
  const radius = organic
    ? `${trim(clamp(tl, 0, 100), 2)}% ${trim(clamp(tr, 0, 100), 2)}% ${trim(clamp(br, 0, 100), 2)}% ${trim(clamp(bl, 0, 100), 2)}% / ${trim(clamp(100 - tr, 10, 90), 2)}% ${trim(clamp(100 - br, 10, 90), 2)}% ${trim(clamp(100 - bl, 10, 90), 2)}% ${trim(clamp(100 - tl, 10, 90), 2)}%`
    : `${trim(tl)}${unit} ${trim(tr)}${unit} ${trim(br)}${unit} ${trim(bl)}${unit}`
  return [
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
})

/* --------------------------------------------------------------------------
 * Type Scale
 * ----------------------------------------------------------------------- */

const typeScale = defineGeneratorTool("type-scale", (input) => {
  const base = clamp(firstNumber(input, ["base", "baseSize"], 16), 1, 256)
  const ratio = clamp(firstNumber(input, ["ratio", "scale"], 1.25), 1.01, 4)
  const steps = Math.round(clamp(firstNumber(input, ["steps", "count"], 6), 1, 24))
  const rows = Array.from({ length: steps }, (_, index) => {
    const pixels = base * ratio ** index
    const rem = pixels / 16
    return {
      step: index + 1,
      pixels,
      rem,
      css: `${trim(rem, 4)}rem`,
    }
  })
  return [
    `${trim(base, 2)}px base · ${trim(ratio, 2)} ratio · ${steps} steps`,
    "",
    "Scale",
    ...rows.map(
      (row) => `  Step ${String(row.step).padStart(2, " ")}  ${trim(row.pixels, 2)}px  ${row.css}`,
    ),
    "",
    "CSS",
    ":root {",
    ...rows.map((row) => `  --text-${row.step}: ${row.css}; /* ${trim(row.pixels, 2)}px */`),
    "}",
    "",
    ...rows.map((row) => `.text-${row.step} { font-size: ${row.css}; }`),
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * Pixel to Rem
 * ----------------------------------------------------------------------- */

interface LengthValue {
  readonly value: number
  readonly unit: "px" | "rem" | "em"
}

const parseLength = (value: string): LengthValue | undefined => {
  const match = /(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem|em)?/i.exec(value)
  if (match === null || match[1] === undefined) return undefined
  const amount = Number.parseFloat(match[1])
  const unit = (match[2] ?? "px").toLowerCase()
  if (!Number.isFinite(amount)) return undefined
  return { value: amount, unit: unit === "rem" ? "rem" : unit === "em" ? "em" : "px" }
}

const pxToRem = defineGeneratorTool("px-to-rem", (input) => {
  const root = clamp(firstNumber(input, ["root", "rootSize"], 16), 1, 256)
  const parent = clamp(firstNumber(input, ["parent", "parentSize"], root), 1, 256)
  const text = textOf(input)
  const parsedLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .flatMap((line) => {
      const parsed = parseLength(line)
      return parsed === undefined ? [] : [parsed]
    })
  const fallback: LengthValue = {
    value: Math.max(0, firstNumber(input, ["value", "size", "amount"], 16)),
    unit: (() => {
      const unit = firstString(input, ["unit"], "px").toLowerCase()
      return unit === "rem" ? "rem" : unit === "em" ? "em" : "px"
    })(),
  }
  const values = parsedLines.length > 0 ? parsedLines : [fallback]
  const rows = values.map((entry) => {
    const pixels =
      entry.unit === "px"
        ? entry.value
        : entry.unit === "rem"
          ? entry.value * root
          : entry.value * parent
    const rem = pixels / root
    const em = pixels / parent
    return { entry, pixels, rem, em }
  })
  return [
    `Root ${trim(root, 2)}px · parent ${trim(parent, 2)}px`,
    "",
    "Conversions",
    ...rows.map(
      (row) =>
        `  ${trim(row.entry.value, 4)}${row.entry.unit} = ${trim(row.pixels, 4)}px = ${trim(row.rem, 4)}rem = ${trim(row.em, 4)}em`,
    ),
    "",
    "CSS",
    ":root {",
    ...rows.map((row) => `  --size: ${trim(row.rem, 4)}rem; /* ${trim(row.pixels, 4)}px */`),
    "}",
    "",
    ...rows.map((row) => `.size { width: ${trim(row.rem, 4)}rem; }`),
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * SVG Tidy
 * ----------------------------------------------------------------------- */

const decodeSvgSource = async (
  input: ToolRunInput,
): Promise<{ readonly svg: string; readonly name: string }> => {
  const text = textOf(input)
  if (text.trim().length > 0) return { svg: text, name: "pasted.svg" }
  const file = input.files[0]
  if (file !== undefined) {
    return { svg: await file.text(), name: file.name }
  }
  return fail("Paste an SVG document or choose an SVG file.")
}

const collapseTag = (value: string): string => {
  let output = ""
  let quote: string | null = null
  let pendingSpace = false
  for (const character of value) {
    if (quote !== null) {
      output += character
      if (character === quote) quote = null
      continue
    }
    if (character === '"' || character === "'") {
      if (pendingSpace && output.length > 0 && !output.endsWith(" ")) output += " "
      pendingSpace = false
      quote = character
      output += character
      continue
    }
    if (/\s/.test(character)) {
      pendingSpace = true
      continue
    }
    if (pendingSpace && output.length > 0) output += " "
    pendingSpace = false
    output += character
  }
  return output
}

const removeElement = (source: string, name: string): string =>
  source
    .replace(new RegExp(`<${name}\\b[^>]*\\/>`, "gi"), "")
    .replace(new RegExp(`<${name}\\b[^>]*>[\\s\\S]*?<\\/${name}>`, "gi"), "")

const minifySvg = (source: string, stripMetadata: boolean): string => {
  let svg = source.replace(/^\uFEFF/, "")
  svg = svg.replace(/<\?xml[\s\S]*?\?>/gi, "")
  svg = svg.replace(/<!DOCTYPE[\s\S]*?>/gi, "")
  svg = svg.replace(/<!--[\s\S]*?-->/g, "")
  if (stripMetadata) {
    svg = removeElement(svg, "metadata")
    svg = removeElement(svg, "sodipodi:namedview")
    svg = svg.replace(/<(?:inkscape|sodipodi):[\w.-]+\b[^>]*\/>/gi, "")
    svg = svg.replace(
      /<(?:inkscape|sodipodi):[\w.-]+\b[^>]*>[\s\S]*?<\/(?:inkscape|sodipodi):[\w.-]+>/gi,
      "",
    )
    svg = svg.replace(/\s(?:inkscape|sodipodi):[\w.-]+=(?:"[^"]*"|'[^']*')/gi, "")
  }
  svg = svg.replace(/<([^<>]*)>/g, (_match, inner: string) =>
    inner.startsWith("!") || inner.startsWith("?") ? `<${inner}>` : `<${collapseTag(inner)}>`,
  )
  svg = svg.replace(/>\s+</g, "><")
  svg = svg.replace(/\s+\/>/g, "/>")
  svg = svg.replace(/\s+>/g, ">")
  svg = svg.replace(/></g, "><")
  return svg.trim()
}

const svgOptimizer = defineTool(
  "svg-optimizer",
  async (input) => {
    const source = await decodeSvgSource(input)
    if (!/<svg[\s>]/i.test(source.svg)) {
      return fail("That does not look like SVG. Include a root <svg> element.")
    }
    const stripMetadata = optionBoolean(
      input,
      "stripMetadata",
      optionBoolean(input, "removeMetadata", true),
    )
    const before = new TextEncoder().encode(source.svg).byteLength
    const optimized = minifySvg(source.svg, stripMetadata)
    if (!/<svg[\s>]/i.test(optimized)) {
      return fail("The SVG could not be optimized. Check that the document is complete.")
    }
    const after = new TextEncoder().encode(optimized).byteLength
    const saved = before === 0 ? 0 : ((before - after) / before) * 100
    return {
      text: [
        `SVG Tidy · ${source.name}`,
        `Before ${formatBytes(before)} · after ${formatBytes(after)} · saved ${trim(Math.max(0, saved), 1)}%`,
        `Animations preserved${stripMetadata ? " · editor metadata removed" : ""}`,
        "",
        optimized,
      ].join("\n"),
    }
  },
  "Minified",
)

/* --------------------------------------------------------------------------
 * SVG to PNG
 * ----------------------------------------------------------------------- */

interface SvgDimensions {
  readonly width: number
  readonly height: number
}

const lengthAttribute = (value: string | undefined): number | undefined => {
  if (value === undefined) return undefined
  const match = /^\s*([\d.]+)\s*(px|pt|pc|cm|mm|in)?\s*$/i.exec(value)
  if (match === null || match[1] === undefined) return undefined
  const amount = Number.parseFloat(match[1])
  if (!Number.isFinite(amount) || amount <= 0) return undefined
  const unit = (match[2] ?? "px").toLowerCase()
  const factor =
    unit === "pt"
      ? 96 / 72
      : unit === "pc"
        ? 16
        : unit === "cm"
          ? 96 / 2.54
          : unit === "mm"
            ? 96 / 25.4
            : unit === "in"
              ? 96
              : 1
  return amount * factor
}

const svgDimensions = (svg: string): SvgDimensions => {
  const widthMatch = /\bwidth\s*=\s*["']([^"']+)["']/i.exec(svg)
  const heightMatch = /\bheight\s*=\s*["']([^"']+)["']/i.exec(svg)
  const viewBoxMatch = /\bviewBox\s*=\s*["']([^"']+)["']/i.exec(svg)
  const viewBox = viewBoxMatch?.[1]
    ?.trim()
    .split(/[\s,]+/)
    .map((part) => Number.parseFloat(part))
  const viewWidth =
    viewBox !== undefined && viewBox.length === 4 && viewBox[2] !== undefined
      ? viewBox[2]
      : undefined
  const viewHeight =
    viewBox !== undefined && viewBox.length === 4 && viewBox[3] !== undefined
      ? viewBox[3]
      : undefined
  const width =
    lengthAttribute(widthMatch?.[1]) ??
    (viewWidth !== undefined && viewWidth > 0 ? viewWidth : undefined)
  const height =
    lengthAttribute(heightMatch?.[1]) ??
    (viewHeight !== undefined && viewHeight > 0 ? viewHeight : undefined)
  const fallbackWidth = width ?? 300
  const fallbackHeight = height ?? 150
  if (width !== undefined && height === undefined) {
    return {
      width: fallbackWidth,
      height: (fallbackWidth * (viewHeight ?? fallbackHeight)) / (viewWidth ?? fallbackWidth),
    }
  }
  if (height !== undefined && width === undefined) {
    return {
      width: (fallbackHeight * (viewWidth ?? fallbackWidth)) / (viewHeight ?? fallbackHeight),
      height: fallbackHeight,
    }
  }
  return { width: fallbackWidth, height: fallbackHeight }
}

const ensureSvgNamespace = (svg: string): string => {
  if (/<svg\b[^>]*\bxmlns\s*=/i.test(svg)) return svg
  return svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"')
}

const canvasToBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== "function") {
      reject(new Error("This browser cannot encode the canvas as PNG."))
      return
    }
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(new Error("The canvas could not be encoded as PNG."))
        return
      }
      resolve(blob)
    }, "image/png")
  })

const rasterizeSvg = async (
  svg: string,
  width: number,
  height: number,
  background: string | undefined,
): Promise<Blob> => {
  const image = new Image()
  const url = URL.createObjectURL(new Blob([ensureSvgNamespace(svg)], { type: "image/svg+xml" }))
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () =>
        reject(new Error("The SVG could not be loaded. Check that it is valid SVG."))
      image.src = url
    })
    const canvas = document.createElement("canvas")
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext("2d")
    if (context === null) {
      throw new Error("The canvas could not be created in this browser.")
    }
    if (background !== undefined) {
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
    }
    context.drawImage(image, 0, 0, width, height)
    return await canvasToBlob(canvas)
  } finally {
    URL.revokeObjectURL(url)
  }
}

const svgToPng = defineTool(
  "svg-to-png",
  async (input) => {
    const source = await decodeSvgSource(input)
    if (!/<svg[\s>]/i.test(source.svg)) {
      return fail("That does not look like SVG. Include a root <svg> element.")
    }
    const intrinsic = svgDimensions(source.svg)
    const requestedWidth = firstNumber(input, ["width", "size", "outputWidth"], 512)
    const requestedHeight = firstNumber(input, ["height", "outputHeight"], 0)
    let width = requestedWidth
    let height = requestedHeight
    if (width <= 0 && height <= 0) {
      width = intrinsic.width
      height = intrinsic.height
    } else if (width <= 0) {
      width = (height * intrinsic.width) / intrinsic.height
    } else if (height <= 0) {
      height = (width * intrinsic.height) / intrinsic.width
    }
    const outputWidth = Math.round(clamp(width, 1, 8192))
    const outputHeight = Math.round(clamp(height, 1, 8192))
    const transparent = optionBoolean(input, "transparent", true)
    const backgroundRaw = firstString(input, ["background", "bg"], "#FFFFFF")
    const background = transparent
      ? undefined
      : formatHex(parseColorInput(backgroundRaw, parseColor("#FFFFFF")) ?? colorOf(255, 255, 255))
    const blob = await rasterizeSvg(source.svg, outputWidth, outputHeight, background)
    const sourceBase = source.name.replace(/\.[^.]+$/, "")
    const doubled =
      Math.abs(outputWidth - intrinsic.width * 2) < 1 &&
      Math.abs(outputHeight - intrinsic.height * 2) < 1
    const fileName = `${sourceBase}${doubled ? "@2x" : `-${outputWidth}x${outputHeight}`}.png`
    return {
      text: [
        `Rasterized ${source.name} → ${fileName}`,
        `${outputWidth} × ${outputHeight} px`,
        transparent ? "Background: transparent" : `Background: ${background ?? "#FFFFFF"}`,
        "PNG · runs on this device",
      ].join("\n"),
      files: [makeFile(fileName, "image/png", [blob])],
    }
  },
  "Rasterized",
)

/* --------------------------------------------------------------------------
 * Pattern Sheet
 * ----------------------------------------------------------------------- */

const cssPattern = defineGeneratorTool("css-pattern-generator", (input) => {
  const pattern = firstString(input, ["pattern", "type"], "dots").toLowerCase()
  const size = clamp(firstNumber(input, ["size", "tile"], 12), 2, 200)
  const foreground = parseColorInput(
    firstString(input, ["foreground", "fg", "ink", "color"], "#111111"),
    parseColor("#111111"),
  )
  const background = parseColorInput(
    firstString(input, ["background", "bg", "paper"], "#F4F0E8"),
    parseColor("#F4F0E8"),
  )
  if (foreground === undefined || background === undefined) {
    return fail("Choose both an ink and a paper color.")
  }
  const fg = formatHex(foreground)
  const bg = formatHex(background)
  const line = Math.max(1, size / 12)
  const dot = Math.max(0.75, size / 8)
  const stripe = Math.max(1, size / 4)
  const sizeText = `${trim(size, 2)}px`
  let image: string
  let backgroundSize: string
  let label: string

  switch (pattern) {
    case "grid":
      label = "Grid"
      image = `linear-gradient(to right, ${fg} ${trim(line, 2)}px, transparent ${trim(line, 2)}px), linear-gradient(to bottom, ${fg} ${trim(line, 2)}px, transparent ${trim(line, 2)}px)`
      backgroundSize = `${sizeText} ${sizeText}`
      break
    case "stripes":
      label = "Stripes"
      image = `repeating-linear-gradient(45deg, ${fg} 0 ${trim(stripe, 2)}px, ${bg} ${trim(stripe, 2)}px ${sizeText})`
      backgroundSize = `${sizeText} ${sizeText}`
      break
    case "checkerboard":
      label = "Checkerboard"
      image = `conic-gradient(${fg} 25%, ${bg} 0 50%, ${fg} 0 75%, ${bg} 0)`
      backgroundSize = `${trim(size, 2)}px ${trim(size, 2)}px`
      break
    case "crosshatch":
      label = "Crosshatch"
      image = `repeating-linear-gradient(45deg, ${fg} 0 ${trim(line, 2)}px, transparent ${trim(line, 2)}px ${sizeText}), repeating-linear-gradient(-45deg, ${fg} 0 ${trim(line, 2)}px, transparent ${trim(line, 2)}px ${sizeText})`
      backgroundSize = `${sizeText} ${sizeText}`
      break
    default:
      label = "Dots"
      image = `radial-gradient(${fg} ${trim(dot, 2)}px, transparent ${trim(dot, 2)}px)`
      backgroundSize = `${sizeText} ${sizeText}`
  }

  return [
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
})

/* --------------------------------------------------------------------------
 * Color Blind Check
 * ----------------------------------------------------------------------- */

type ColorBlindness = "protanopia" | "deuteranopia" | "tritanopia" | "achromatopsia"

const COLOR_BLINDNESS_TYPES: ReadonlyArray<ColorBlindness> = [
  "protanopia",
  "deuteranopia",
  "tritanopia",
  "achromatopsia",
]

const DEFICIENCY_MATRIX: Readonly<
  Record<Exclude<ColorBlindness, "achromatopsia">, ReadonlyArray<number>>
> = {
  protanopia: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525],
}

const simulateColor = (color: RgbaColor, type: ColorBlindness): RgbaColor => {
  const r = srgbToLinear(color.r)
  const g = srgbToLinear(color.g)
  const b = srgbToLinear(color.b)
  if (type === "achromatopsia") {
    const gray = 0.2126 * r + 0.7152 * g + 0.0722 * b
    const encoded = linearToSrgb(gray) * 255
    return colorOf(encoded, encoded, encoded, color.a)
  }
  const matrix = DEFICIENCY_MATRIX[type]
  const red = (matrix[0] ?? 0) * r + (matrix[1] ?? 0) * g + (matrix[2] ?? 0) * b
  const green = (matrix[3] ?? 0) * r + (matrix[4] ?? 0) * g + (matrix[5] ?? 0) * b
  const blue = (matrix[6] ?? 0) * r + (matrix[7] ?? 0) * g + (matrix[8] ?? 0) * b
  return colorOf(
    linearToSrgb(red) * 255,
    linearToSrgb(green) * 255,
    linearToSrgb(blue) * 255,
    color.a,
  )
}

const colorBlindnessSimulator = defineGeneratorTool("color-blindness-simulator", (input) => {
  const raw =
    textOf(input).trim().length > 0
      ? textOf(input)
      : firstString(input, ["colors", "palette", "value"], "#E76F51\n#2A9D8F")
  const colors = parseColorList(raw)
  if (colors.length === 0) return fail("Paste at least one color to preview.")
  const requested = firstString(input, ["simulation", "type", "deficiency"], "all").toLowerCase()
  const selected = COLOR_BLINDNESS_TYPES.filter((type) => requested === "all" || requested === type)
  const types = selected.length === 0 ? COLOR_BLINDNESS_TYPES : selected
  const swatch = (color: RgbaColor): string => `${"█".repeat(4)} ${formatHex(color)}`
  return [
    `Color blind preview · ${colors.length} color${colors.length === 1 ? "" : "s"}`,
    "Approximate simulation in linear RGB",
    "",
    ...colors.flatMap((color, index) => [
      `${index + 1}. Original ${formatHex(color)}`,
      `   original       ${swatch(color)}`,
      ...types.map((type) => `   ${type.padEnd(14)} ${swatch(simulateColor(color, type))}`),
      "",
    ]),
    "Hex values are copyable. Check text and UI labels, not color alone.",
  ].join("\n")
})

/* --------------------------------------------------------------------------
 * Registry
 * ----------------------------------------------------------------------- */

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "color-tools": colorTools,
  "contrast-checker": contrastChecker,
  "palette-generator": paletteGenerator,
  "gradient-generator": gradientGenerator,
  "css-shadow": cssShadow,
  "border-radius": borderRadius,
  "type-scale": typeScale,
  "px-to-rem": pxToRem,
  "svg-optimizer": svgOptimizer,
  "svg-to-png": svgToPng,
  "css-pattern-generator": cssPattern,
  "color-blindness-simulator": colorBlindnessSimulator,
}
