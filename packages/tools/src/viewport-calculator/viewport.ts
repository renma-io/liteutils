/** Pixel and viewport-unit conversion, with no access to the live window. */

export type ViewportUnit = "vw" | "vh" | "vmin" | "vmax" | "rem"

export interface ViewportInput {
  readonly width: number
  readonly height: number
  readonly rootFontSize: number
}

export interface UnitValues {
  readonly vw: number
  readonly vh: number
  readonly vmin: number
  readonly vmax: number
  readonly rem: number
}

const validate = (input: ViewportInput): void => {
  if (!Number.isFinite(input.width) || input.width <= 0) {
    throw new Error("The viewport width must be greater than zero.")
  }
  if (!Number.isFinite(input.height) || input.height <= 0) {
    throw new Error("The viewport height must be greater than zero.")
  }
  if (!Number.isFinite(input.rootFontSize) || input.rootFontSize <= 0) {
    throw new Error("The root font size must be greater than zero.")
  }
}

export const unitsForPixels = (pixels: number, input: ViewportInput): UnitValues => {
  validate(input)
  const min = Math.min(input.width, input.height)
  const max = Math.max(input.width, input.height)
  return {
    vw: (pixels / input.width) * 100,
    vh: (pixels / input.height) * 100,
    vmin: (pixels / min) * 100,
    vmax: (pixels / max) * 100,
    rem: pixels / input.rootFontSize,
  }
}

export const pixelsPerUnit = (input: ViewportInput): UnitValues => {
  validate(input)
  const min = Math.min(input.width, input.height)
  const max = Math.max(input.width, input.height)
  return {
    vw: input.width / 100,
    vh: input.height / 100,
    vmin: min / 100,
    vmax: max / 100,
    rem: input.rootFontSize,
  }
}

export const pixelsForUnit = (amount: number, unit: ViewportUnit, input: ViewportInput): number => {
  validate(input)
  const perUnit = pixelsPerUnit(input)[unit]
  return amount * perUnit
}
