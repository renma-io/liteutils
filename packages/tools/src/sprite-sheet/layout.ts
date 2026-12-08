export interface SpriteFrame {
  readonly name: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface SpriteGeometry {
  readonly width: number
  readonly height: number
  readonly rows: number
  readonly cell: number
  readonly frames: ReadonlyArray<SpriteFrame>
}

export const spriteGeometry = (
  names: ReadonlyArray<string>,
  columns: number,
  cellSize: number,
  padding: number,
): SpriteGeometry => {
  const count = Math.max(1, names.length)
  const cols = Math.max(1, Math.min(16, Math.round(columns)))
  const cell = Math.max(1, Math.round(cellSize))
  const gap = Math.max(0, Math.round(padding))
  const rows = Math.ceil(count / cols)
  const width = gap * 2 + cols * cell + Math.max(0, cols - 1) * gap
  const height = gap * 2 + rows * cell + Math.max(0, rows - 1) * gap
  const frames = names.map((name, index) => ({
    name,
    x: gap + (index % cols) * (cell + gap),
    y: gap + Math.floor(index / cols) * (cell + gap),
    width: cell,
    height: cell,
  }))
  return { width, height, rows, cell, frames }
}

export const atlasJson = (geometry: SpriteGeometry): string =>
  JSON.stringify(
    {
      meta: {
        width: geometry.width,
        height: geometry.height,
        rows: geometry.rows,
        cell: geometry.cell,
      },
      frames: geometry.frames,
    },
    null,
    2,
  )

/** Unique keys keep an atlas valid when two inputs share a file name. */
export const uniqueNames = (
  files: ReadonlyArray<{ readonly name: string }>,
): ReadonlyArray<string> => {
  const counts = new Map<string, number>()
  return files.map((file) => {
    const seen = counts.get(file.name) ?? 0
    counts.set(file.name, seen + 1)
    if (seen === 0) return file.name
    const dot = file.name.lastIndexOf(".")
    return dot > 0
      ? `${file.name.slice(0, dot)}-${seen + 1}${file.name.slice(dot)}`
      : `${file.name}-${seen + 1}`
  })
}
