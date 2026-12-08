export interface TileRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
  readonly column: number
  readonly row: number
}

/**
 * Integer tile boundaries for a columns × rows grid. The last tile absorbs the
 * remainder so the rectangles always cover `width` × `height` exactly.
 */
export const tileRects = (
  width: number,
  height: number,
  columns: number,
  rows: number,
): ReadonlyArray<TileRect> => {
  const safeWidth = Math.max(1, Math.round(width))
  const safeHeight = Math.max(1, Math.round(height))
  const safeColumns = Math.max(1, Math.min(8, Math.round(columns)))
  const safeRows = Math.max(1, Math.min(8, Math.round(rows)))
  const tiles: Array<TileRect> = []
  for (let row = 0; row < safeRows; row += 1) {
    const top = Math.floor((row * safeHeight) / safeRows)
    const bottom = Math.floor(((row + 1) * safeHeight) / safeRows)
    for (let column = 0; column < safeColumns; column += 1) {
      const left = Math.floor((column * safeWidth) / safeColumns)
      const right = Math.floor(((column + 1) * safeWidth) / safeColumns)
      tiles.push({
        x: left,
        y: top,
        width: Math.max(1, right - left),
        height: Math.max(1, bottom - top),
        column,
        row,
      })
    }
  }
  return tiles
}

export const tileCount = (columns: number, rows: number): number =>
  Math.max(1, Math.min(8, Math.round(columns))) * Math.max(1, Math.min(8, Math.round(rows)))
