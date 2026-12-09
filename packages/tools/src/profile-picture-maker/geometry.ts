/** Fit an image into a square profile canvas without touching a canvas API. */

export type ProfileFit = "cover" | "contain"

export interface DrawRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export const drawRect = (
  sourceWidth: number,
  sourceHeight: number,
  size: number,
  fit: ProfileFit,
): DrawRect => {
  if (sourceWidth <= 0 || sourceHeight <= 0 || size <= 0) {
    throw new Error("The image and the output size must be positive.")
  }
  const scale =
    fit === "cover"
      ? Math.max(size / sourceWidth, size / sourceHeight)
      : Math.min(size / sourceWidth, size / sourceHeight)
  const width = sourceWidth * scale
  const height = sourceHeight * scale
  return {
    x: (size - width) / 2,
    y: (size - height) / 2,
    width,
    height,
  }
}
