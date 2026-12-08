const gcd = (left: number, right: number): number => {
  let a = Math.abs(Math.round(left))
  let b = Math.abs(Math.round(right))
  while (b > 0) {
    const remainder = a % b
    a = b
    b = remainder
  }
  return Math.max(1, a)
}

const decimalsOf = (value: number): number => {
  const text = String(value)
  const dot = text.indexOf(".")
  return dot === -1 ? 0 : text.length - dot - 1
}

export interface SimplifiedRatio {
  readonly width: number
  readonly height: number
  readonly label: string
  readonly decimal: number
  readonly orientation: "landscape" | "portrait" | "square"
}

/**
 * Reduces a pixel size to the smallest whole-number ratio. Up to three decimal
 * places are scaled out first, so 1.85:1 becomes 37:20 instead of a rounding
 * artefact.
 */
export const simplifyRatio = (width: number, height: number): SimplifiedRatio => {
  const safeWidth = Math.max(1, width)
  const safeHeight = Math.max(1, height)
  const scale = Math.min(3, Math.max(decimalsOf(safeWidth), decimalsOf(safeHeight)))
  const factor = 10 ** scale
  const divisor = gcd(Math.round(safeWidth * factor), Math.round(safeHeight * factor))
  const numerator = Math.round((safeWidth * factor) / divisor)
  const denominator = Math.round((safeHeight * factor) / divisor)
  const decimal = safeWidth / safeHeight
  return {
    width: numerator,
    height: denominator,
    label: `${numerator}:${denominator}`,
    decimal,
    orientation: Math.abs(decimal - 1) < 1e-9 ? "square" : decimal > 1 ? "landscape" : "portrait",
  }
}

export const heightForWidth = (width: number, height: number, targetWidth: number): number =>
  Math.max(1, Math.round((Math.max(1, targetWidth) * Math.max(1, height)) / Math.max(1, width)))

export const widthForHeight = (width: number, height: number, targetHeight: number): number =>
  Math.max(1, Math.round((Math.max(1, targetHeight) * Math.max(1, width)) / Math.max(1, height)))

export const COMMON_WIDTHS = [320, 640, 960, 1280, 1920, 2560, 3840] as const
