/**
 * Pure geometry for the PDF layout job. Nothing here loads a PDF; keeping the
 * imposition order and box math separate makes the unusual page orders easy to
 * test without decoding generated documents.
 */

export const MM_TO_PT = 72 / 25.4

export type PaperId = "a4" | "letter" | "legal"
export type Orientation = "portrait" | "landscape"
export type FitMode = "contain" | "stretch"

export interface Size {
  readonly width: number
  readonly height: number
}

export interface Box {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface Placement {
  readonly x: number
  readonly y: number
  readonly xScale: number
  readonly yScale: number
  readonly rotation: number
}

const PAPERS: Readonly<Record<PaperId, Size>> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
  legal: { width: 612, height: 1008 },
}

export const mmToPt = (value: number): number => value * MM_TO_PT

export const paperSize = (paper: PaperId, orientation: Orientation): Size => {
  const size = PAPERS[paper]
  return orientation === "landscape"
    ? { width: size.height, height: size.width }
    : { width: size.width, height: size.height }
}

/** Normalise a PDF rotation entry to 0, 90, 180 or 270 degrees. */
export const normalizeRotation = (angle: number): number => {
  const snapped = Math.round(angle / 90) * 90
  return ((snapped % 360) + 360) % 360
}

export interface SourcePageSize extends Size {
  readonly rotation: number
}

export const visualSize = (source: SourcePageSize): Size => {
  const rotation = normalizeRotation(source.rotation)
  return rotation === 90 || rotation === 270
    ? { width: source.height, height: source.width }
    : { width: source.width, height: source.height }
}

/**
 * Put a whole source page inside a box. `contain` preserves proportions;
 * `stretch` fills the box. Rotated pages are positioned by their visual
 * bounding box because pdf-lib draws the embedded page around its origin.
 */
export const placementFor = (
  source: SourcePageSize,
  box: Box,
  fit: FitMode = "contain",
): Placement => {
  const rotation = normalizeRotation(source.rotation)
  const swapped = rotation === 90 || rotation === 270
  const visual = visualSize(source)
  let xScale: number
  let yScale: number
  if (fit === "stretch") {
    xScale = swapped ? box.height / source.width : box.width / source.width
    yScale = swapped ? box.width / source.height : box.height / source.height
  } else {
    const scale = Math.min(box.width / visual.width, box.height / visual.height)
    xScale = scale
    yScale = scale
  }
  const objectWidth = source.width * xScale
  const objectHeight = source.height * yScale
  let x: number
  let y: number
  switch (rotation) {
    case 90:
      x = box.x + (box.width + objectHeight) / 2
      y = box.y + (box.height - objectWidth) / 2
      break
    case 180:
      x = box.x + (box.width + objectWidth) / 2
      y = box.y + (box.height + objectHeight) / 2
      break
    case 270:
      x = box.x + (box.width - objectHeight) / 2
      y = box.y + (box.height + objectWidth) / 2
      break
    default:
      x = box.x + (box.width - objectWidth) / 2
      y = box.y + (box.height - objectHeight) / 2
  }
  return { x, y, xScale, yScale, rotation }
}

/**
 * Saddle-stitch imposition for two pages per side. Pages are padded to a
 * multiple of four with blank slots. Each group of four slots is one sheet's
 * front and back, in reading order for a left-bound booklet.
 */
export const bookletOrder = (pageCount: number): ReadonlyArray<number | null> => {
  const total = Math.ceil(pageCount / 4) * 4
  const slots: Array<number | null> = []
  const page = (number: number): number | null =>
    number >= 1 && number <= pageCount ? number : null
  for (let sheet = 0; sheet < total / 4; sheet += 1) {
    slots.push(page(total - sheet * 2), page(1 + sheet * 2))
    slots.push(page(2 + sheet * 2), page(total - 1 - sheet * 2))
  }
  return slots
}

export type PagesPerSheet = 2 | 4 | 6 | 9

/** Rows are laid out top to bottom; landscape swaps a tall grid on its side. */
export const nupGrid = (
  perSheet: PagesPerSheet,
  orientation: Orientation,
): { readonly columns: number; readonly rows: number } => {
  const base =
    perSheet === 2
      ? { columns: 2, rows: 1 }
      : perSheet === 4
        ? { columns: 2, rows: 2 }
        : perSheet === 6
          ? { columns: 2, rows: 3 }
          : { columns: 3, rows: 3 }
  return orientation === "landscape" && base.rows > base.columns
    ? { columns: base.rows, rows: base.columns }
    : base
}

export const nupBoxes = (
  sheet: Size,
  columns: number,
  rows: number,
  margin: number,
  gutter: number,
): ReadonlyArray<Box> => {
  const usableWidth = sheet.width - margin * 2 - gutter * (columns - 1)
  const usableHeight = sheet.height - margin * 2 - gutter * (rows - 1)
  if (usableWidth <= 0 || usableHeight <= 0) {
    throw new Error("The margin and gutter leave no room for pages.")
  }
  const cellWidth = usableWidth / columns
  const cellHeight = usableHeight / rows
  const boxes: Box[] = []
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      boxes.push({
        x: margin + column * (cellWidth + gutter),
        y: sheet.height - margin - (row + 1) * cellHeight - row * gutter,
        width: cellWidth,
        height: cellHeight,
      })
    }
  }
  return boxes
}
