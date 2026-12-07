import { colorOf, formatHex, formatRgb, parseColor, type RgbaColor } from "../_shared/color.ts"

/**
 * Shared CSS construction and safety helpers for the CSS generator presets.
 *
 * The implementation never pastes a raw field value into a declaration. Every
 * number is clamped, every color is parsed by the shared studio parser, and a
 * class name is reduced to the characters a CSS identifier may contain.
 */

export const clampNumber = (value: number, minimum: number, maximum: number): number => {
  if (!Number.isFinite(value)) return minimum
  return Math.min(maximum, Math.max(minimum, value))
}

/** Whole pixels and percentages keep the generated declarations stable. */
export const wholeNumber = (
  value: number,
  minimum: number,
  maximum: number,
  fallback = minimum,
): number => Math.round(clampNumber(Number.isFinite(value) ? value : fallback, minimum, maximum))

/** Frequencies keep two decimals so the SVG and the copy stay byte-identical. */
export const decimalNumber = (
  value: number,
  minimum: number,
  maximum: number,
  fallback = minimum,
): number => {
  const clamped = clampNumber(Number.isFinite(value) ? value : fallback, minimum, maximum)
  return Math.round(clamped * 100) / 100
}

/**
 * Reduce an arbitrary field value to an ASCII class name. Braces, quotes,
 * semicolons, whitespace and Unicode punctuation all collapse to a single
 * dash, and a leading digit is prefixed so the result is always a valid CSS
 * identifier. The fallback keeps an empty input usable.
 */
export const safeClassName = (value: string): string => {
  const name = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/[^a-zA-Z0-9_-]+/gu, "-")
    .replace(/-{2,}/gu, "-")
    .replace(/^[-_]+|[-_]+$/gu, "")
    .slice(0, 48)
  if (name.length === 0) return "css-art"
  return /^[0-9]/u.test(name) ? `css-${name}` : name
}

/**
 * Parse a color field and fall back to a known good value. `F.color` already
 * validates the field, so the fallback is a second line of defence for direct
 * helper use and for old saved values.
 */
export const cssColor = (value: string, fallback: string): RgbaColor =>
  parseColor(value) ?? parseColor(fallback) ?? colorOf(0, 0, 0)

/** Use the shortest faithful form: hex for opaque colors, rgba for alpha. */
export const cssColorValue = (color: RgbaColor): string =>
  color.a < 0.999 ? formatRgb(color) : formatHex(color)

/** Replace the alpha instead of scaling it; a tint is an explicit choice. */
export const withAlpha = (color: RgbaColor, alpha: number): RgbaColor =>
  colorOf(color.r, color.g, color.b, clampNumber(alpha, 0, 1))

/** A zero border is one token, so the output never reads `0px solid`. */
export const borderValue = (width: number, color: RgbaColor): string =>
  width <= 0 ? "0" : `${width}px solid ${cssColorValue(color)}`

const length = (value: number): string => (value === 0 ? "0" : `${value}px`)

export const boxShadowValue = (x: number, y: number, blur: number, color: RgbaColor): string =>
  `${length(x)} ${length(y)} ${length(blur)} ${cssColorValue(color)}`

/**
 * A small deterministic PRNG (mulberry32). The same seed always produces the
 * same blob, with no crypto, clock or locale dependency.
 */
export const seededRandom = (seed: number): (() => number) => {
  let state = Math.trunc(Number.isFinite(seed) ? seed : 0) >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}
