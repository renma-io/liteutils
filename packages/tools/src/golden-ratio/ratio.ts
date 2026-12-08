/** The golden ratio and the three useful ways to apply it. */
export const PHI = (1 + Math.sqrt(5)) / 2

export type RatioMode = "width" | "height" | "split"

export interface GoldenSides {
  readonly long: number
  readonly short: number
  readonly total: number
}

export const goldenSides = (value: number, mode: RatioMode): GoldenSides => {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Enter a positive number.")
  }
  if (mode === "width") {
    const long = value
    const short = long / PHI
    return { long, short, total: long + short }
  }
  if (mode === "height") {
    const short = value
    const long = short * PHI
    return { long, short, total: long + short }
  }
  const total = value
  return {
    long: (total * PHI) / (PHI + 1),
    short: total / (PHI + 1),
    total,
  }
}
