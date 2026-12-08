export interface FrameSelection {
  readonly start: number
  readonly interval: number
  readonly count: number
}

/** Timestamps inside the clip; the last one stops just before the duration. */
export const frameTimes = (duration: number, selection: FrameSelection): ReadonlyArray<number> => {
  if (!Number.isFinite(duration) || duration <= 0) return []
  const start = Math.max(0, Number.isFinite(selection.start) ? selection.start : 0)
  const interval = Math.max(0.1, Number.isFinite(selection.interval) ? selection.interval : 1)
  const count = Math.min(48, Math.max(1, Math.round(selection.count)))
  if (start >= duration - 0.001) return []
  const times: Array<number> = []
  for (let index = 0; index < count; index += 1) {
    const time = start + index * interval
    if (time >= duration - 0.001) break
    times.push(Math.round(time * 1_000) / 1_000)
  }
  return times
}

export const extensionFor = (format: string): string => (format === "jpeg" ? "jpg" : "png")

export const mimeFor = (format: string): string => (format === "jpeg" ? "image/jpeg" : "image/png")

export const frameName = (sourceName: string, index: number, format: string): string => {
  const base = sourceName.slice(0, Math.max(0, sourceName.lastIndexOf("."))) || sourceName
  return `${base}-frame-${String(index + 1).padStart(2, "0")}.${extensionFor(format)}`
}

export const sheetName = (sourceName: string, format: string): string => {
  const base = sourceName.slice(0, Math.max(0, sourceName.lastIndexOf("."))) || sourceName
  return `${base}-thumbnails.${extensionFor(format)}`
}

export interface SheetLayout {
  readonly columns: number
  readonly rows: number
  readonly width: number
  readonly height: number
}

export const sheetLayout = (
  frameCount: number,
  requestedColumns: number,
  cellWidth: number,
  cellHeight: number,
): SheetLayout => {
  const count = Math.max(1, Math.round(frameCount))
  const columns = Math.min(count, Math.min(8, Math.max(1, Math.round(requestedColumns))))
  const rows = Math.ceil(count / columns)
  return {
    columns,
    rows,
    width: Math.max(1, Math.round(cellWidth)) * columns,
    height: Math.max(1, Math.round(cellHeight)) * rows,
  }
}
