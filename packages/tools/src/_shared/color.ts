/**
 * Color parsing and formatting shared by the design tools.
 *
 * This is a copy of the frozen `studio.ts` color helpers, limited to the
 * formats the legacy pages accepted: HEX, RGB, HSL, HSV and OKLCH plus the
 * common named colors. It stays free of DOM APIs so it runs during prerender.
 */

export interface RgbaColor {
  readonly r: number
  readonly g: number
  readonly b: number
  readonly a: number
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export const colorOf = (r: number, g: number, b: number, a = 1): RgbaColor => ({
  r: clamp(r, 0, 255),
  g: clamp(g, 0, 255),
  b: clamp(b, 0, 255),
  a: clamp(a, 0, 1),
})

const round = (value: number, digits = 2): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const trimNumber = (value: number, digits = 2): string => {
  const rounded = round(value, digits)
  if (rounded === 0) return "0"
  if (Number.isInteger(rounded)) return String(rounded)
  return String(rounded).replace(/0+$/u, "").replace(/\.$/u, "")
}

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
    : main.split(/\s+/u).filter((part) => part.length > 0)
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

export const fromHsl = (
  hue: number,
  saturation: number,
  lightness: number,
  alpha = 1,
): RgbaColor => {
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

export const fromHsv = (hue: number, saturation: number, value: number, alpha = 1): RgbaColor => {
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

export const srgbToLinear = (value: number): number => {
  const channel = clamp(value, 0, 255) / 255
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
}

export const fromOklch = (lightness: number, chroma: number, hue: number, alpha = 1): RgbaColor => {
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

const expandHexPart = (part: string): number => {
  const full = part.length === 1 ? `${part}${part}` : part
  return Number.parseInt(full, 16)
}

const parseHex = (value: string): RgbaColor | undefined => {
  const hex = value.trim().replace(/^#/u, "")
  if (!/^[0-9a-f]+$/iu.test(hex)) return undefined
  if (hex.length === 3 || hex.length === 4) {
    const r = expandHexPart(hex.slice(0, 1))
    const g = expandHexPart(hex.slice(1, 2))
    const b = expandHexPart(hex.slice(2, 3))
    const a = hex.length === 4 ? expandHexPart(hex.slice(3, 4)) : 255
    return colorOf(r, g, b, a / 255)
  }
  if (hex.length === 6 || hex.length === 8) {
    const r = expandHexPart(hex.slice(0, 2))
    const g = expandHexPart(hex.slice(2, 4))
    const b = expandHexPart(hex.slice(4, 6))
    const a = hex.length === 8 ? expandHexPart(hex.slice(6, 8)) : 255
    return colorOf(r, g, b, a / 255)
  }
  return undefined
}

export const parseColor = (value: string): RgbaColor | undefined => {
  const input = value.trim()
  if (input.length === 0) return undefined
  const named = NAMED_COLORS[input.toLowerCase()]
  if (named !== undefined) return parseHex(named)
  if (input.startsWith("#") || /^[0-9a-f]{3,8}$/iu.test(input)) return parseHex(input)

  const call = /^([a-z]+)\(([\s\S]*)\)$/iu.exec(input)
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

export const toHsl = (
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

export const toHsv = (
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

export const toOklch = (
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

export const formatHex = (color: RgbaColor, withAlpha = true): string => {
  const base = `#${hexChannel(color.r)}${hexChannel(color.g)}${hexChannel(color.b)}`
  return withAlpha && color.a < 0.999 ? `${base}${hexChannel(color.a * 255)}` : base
}

export const formatRgb = (color: RgbaColor): string =>
  color.a < 0.999
    ? `rgba(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)}, ${trimNumber(color.a, 3)})`
    : `rgb(${Math.round(color.r)},${Math.round(color.g)},${Math.round(color.b)})`

export const formatHsl = (color: RgbaColor): string => {
  const hsl = toHsl(color)
  return `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s * 100)}%, ${Math.round(hsl.l * 100)}%)`
}

export const formatHsv = (color: RgbaColor): string => {
  const hsv = toHsv(color)
  return `hsv(${Math.round(hsv.h)}, ${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%)`
}

export const formatOklch = (color: RgbaColor): string => {
  const oklch = toOklch(color)
  return `oklch(${trimNumber(oklch.l, 3)} ${trimNumber(oklch.c, 3)} ${trimNumber(oklch.h, 1)})`
}

export const mixColors = (from: RgbaColor, to: RgbaColor, amount: number): RgbaColor => {
  const t = clamp(amount, 0, 1)
  return colorOf(
    from.r + (to.r - from.r) * t,
    from.g + (to.g - from.g) * t,
    from.b + (to.b - from.b) * t,
    from.a + (to.a - from.a) * t,
  )
}

export const rotateHue = (color: RgbaColor, degrees: number): RgbaColor => {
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

export const contrastRatio = (foreground: RgbaColor, background: RgbaColor): number => {
  const backdrop = background.a < 0.999 ? over(background, colorOf(255, 255, 255)) : background
  const front = over(foreground, backdrop)
  const light = Math.max(luminance(front), luminance(backdrop))
  const dark = Math.min(luminance(front), luminance(backdrop))
  return (light + 0.05) / (dark + 0.05)
}
