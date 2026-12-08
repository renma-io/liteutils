export interface SheetGeometry {
  readonly width: number
  readonly height: number
  readonly rows: number
  readonly titleHeight: number
  readonly labelHeight: number
  readonly cells: ReadonlyArray<{ readonly x: number; readonly y: number }>
}

export interface SheetOptions {
  readonly count: number
  readonly columns: number
  readonly cellSize: number
  readonly gap: number
  readonly padding: number
  readonly labels: boolean
  readonly title: boolean
  /** Space above the first row when a title is present. */
  readonly titleHeight?: number
  /** Space below each cell when labels are on. */
  readonly labelHeight?: number
}

/**
 * The sheet geometry is pure so the Node suite can pin the width, height and
 * cell positions without a canvas.
 */
export const sheetGeometry = (options: SheetOptions): SheetGeometry => {
  const count = Math.max(0, Math.round(options.count))
  const columns = Math.max(1, Math.round(options.columns))
  const rows = Math.max(1, Math.ceil(count / columns))
  const titleHeight = options.title ? (options.titleHeight ?? 48) : 0
  const labelHeight = options.labels ? (options.labelHeight ?? 20) : 0
  const cellSize = Math.max(1, Math.round(options.cellSize))
  const gap = Math.max(0, Math.round(options.gap))
  const padding = Math.max(0, Math.round(options.padding))
  const width = padding * 2 + columns * cellSize + Math.max(0, columns - 1) * gap
  const height =
    padding * 2 + titleHeight + rows * (cellSize + labelHeight) + Math.max(0, rows - 1) * gap
  const cells = Array.from({ length: count }, (_, index) => ({
    x: padding + (index % columns) * (cellSize + gap),
    y: padding + titleHeight + Math.floor(index / columns) * (cellSize + labelHeight + gap),
  }))
  return { width, height, rows, titleHeight, labelHeight, cells }
}

/**
 * A source rectangle for `drawImage` that fills a square cell without
 * stretching the image.
 */
export const coverSourceRect = (
  width: number,
  height: number,
  cellSize: number,
): { readonly x: number; readonly y: number; readonly width: number; readonly height: number } => {
  const side = Math.min(width, height)
  return {
    x: Math.max(0, Math.round((width - side) / 2)),
    y: Math.max(0, Math.round((height - side) / 2)),
    width: Math.max(1, side),
    height: Math.max(1, side),
  }
}

/** A file name shortened with an ellipsis to fit the available width. */
export const fitLabel = (
  name: string,
  maxWidth: number,
  measure: (value: string) => number,
): string => {
  if (measure(name) <= maxWidth) return name
  let clipped = name
  while (clipped.length > 1 && measure(`${clipped}…`) > maxWidth) {
    clipped = clipped.slice(0, -1)
  }
  return `${clipped}…`
}
