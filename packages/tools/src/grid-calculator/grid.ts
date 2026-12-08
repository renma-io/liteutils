/** Snap a pixel size to a fixed design grid without floating point drift. */

export type GridRounding = "nearest" | "down" | "up"

export interface GridSnap {
  readonly units: number
  readonly pixels: number
  readonly difference: number
  readonly remainder: number
  readonly rawUnits: number
}

export const snapToGrid = (size: number, grid: number, rounding: GridRounding): GridSnap => {
  if (!Number.isFinite(size) || size < 0) {
    throw new Error("Enter a size of zero or more pixels.")
  }
  if (!Number.isFinite(grid) || grid <= 0) {
    throw new Error("The grid must be a positive number of pixels.")
  }
  const rawUnits = size / grid
  const units =
    rounding === "down"
      ? Math.floor(rawUnits)
      : rounding === "up"
        ? Math.ceil(rawUnits)
        : Math.round(rawUnits)
  const pixels = units * grid
  return {
    units,
    pixels,
    difference: pixels - size,
    remainder: size - Math.floor(rawUnits) * grid,
    rawUnits,
  }
}
