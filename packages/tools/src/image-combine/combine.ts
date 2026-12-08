export type CombineDirection = "horizontal" | "vertical"
export type CombineAlign = "start" | "center" | "end"

export interface ImageSize {
  readonly width: number
  readonly height: number
}

export interface Placement {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface CombineLayout {
  readonly width: number
  readonly height: number
  readonly placements: ReadonlyArray<Placement>
}

const offsetFor = (available: number, align: CombineAlign): number => {
  if (available <= 0) return 0
  if (align === "center") return Math.round(available / 2)
  if (align === "end") return available
  return 0
}

/**
 * Place images along one axis. The cross axis aligns to the start, centre or
 * end of the widest/tallest image, and the margin and gap are exact pixels.
 */
export const combineLayout = (input: {
  readonly sizes: ReadonlyArray<ImageSize>
  readonly direction: CombineDirection
  readonly gap: number
  readonly margin: number
  readonly align: CombineAlign
}): CombineLayout => {
  const sizes = input.sizes.filter((size) => size.width > 0 && size.height > 0)
  const gap = Math.max(0, Math.round(input.gap))
  const margin = Math.max(0, Math.round(input.margin))
  if (sizes.length === 0) return { width: 0, height: 0, placements: [] }
  if (input.direction === "horizontal") {
    const width =
      margin * 2 + sizes.reduce((sum, size) => sum + size.width, 0) + gap * (sizes.length - 1)
    const height = margin * 2 + Math.max(...sizes.map((size) => size.height))
    let x = margin
    const placements = sizes.map((size) => {
      const placement = {
        x,
        y: margin + offsetFor(height - margin * 2 - size.height, input.align),
        width: size.width,
        height: size.height,
      }
      x += size.width + gap
      return placement
    })
    return { width, height, placements }
  }
  const width = margin * 2 + Math.max(...sizes.map((size) => size.width))
  const height =
    margin * 2 + sizes.reduce((sum, size) => sum + size.height, 0) + gap * (sizes.length - 1)
  let y = margin
  const placements = sizes.map((size) => {
    const placement = {
      x: margin + offsetFor(width - margin * 2 - size.width, input.align),
      y,
      width: size.width,
      height: size.height,
    }
    y += size.height + gap
    return placement
  })
  return { width, height, placements }
}

export const combineReceipt = (input: {
  readonly direction: CombineDirection
  readonly count: number
  readonly width: number
  readonly height: number
  readonly outputName: string
  readonly outputBytes: number
}): string => {
  const format =
    input.outputBytes < 1024
      ? `${input.outputBytes} B`
      : `${Math.round(input.outputBytes / 1024)} KB`
  return [
    input.direction === "horizontal"
      ? `Combined ${input.count} images side by side into ${input.width} × ${input.height} px.`
      : `Stacked ${input.count} images top to bottom into ${input.width} × ${input.height} px.`,
    `Output: ${input.outputName} (${format})`,
    "The images stayed in memory until this download. Nothing was uploaded.",
  ].join("\n")
}
