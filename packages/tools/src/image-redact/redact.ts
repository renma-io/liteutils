import { B, fmt, type Result } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  canvasBlob,
  context2d,
  createCanvas,
  decodeImage,
  guardCanvas,
  imageInputError,
  normalizeHexColor,
  parseHexColor,
  requireImageFile,
} from "../_shared/image.ts"

export type RedactTool = "blur" | "solid" | "pixelate"

export interface RedactRegion {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface RedactValues {
  readonly tool: RedactTool
  readonly blurRadius: number
  readonly blockSize: number
  readonly solidColor: string
  readonly outputName: string
}

export interface RedactFrame {
  readonly data: Uint8ClampedArray
  readonly width: number
  readonly height: number
}

export interface PixelRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

/** Normalise a fractional region and reject one with no visible area. */
export const normalizeRegion = (region: RedactRegion): RedactRegion | undefined => {
  const x = clamp(region.x, 0, 1)
  const y = clamp(region.y, 0, 1)
  const right = clamp(region.x + region.width, 0, 1)
  const bottom = clamp(region.y + region.height, 0, 1)
  const width = right - x
  const height = bottom - y
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return undefined
  }
  const round = (value: number): number => Math.round(value * 1_000_000) / 1_000_000
  return { x: round(x), y: round(y), width: round(width), height: round(height) }
}

export const pixelRectOf = (
  region: RedactRegion,
  width: number,
  height: number,
): PixelRect | undefined => {
  const normalized = normalizeRegion(region)
  if (normalized === undefined) return undefined
  const x = Math.max(0, Math.floor(normalized.x * width))
  const y = Math.max(0, Math.floor(normalized.y * height))
  const right = Math.min(width, Math.ceil((normalized.x + normalized.width) * width))
  const bottom = Math.min(height, Math.ceil((normalized.y + normalized.height) * height))
  if (right <= x || bottom <= y) return undefined
  return { x, y, width: right - x, height: bottom - y }
}

/**
 * Separable box blur over a padded copy of the region. The padding lets the
 * blur read real pixels past the selection edge, so a redaction does not grow
 * a dark border from transparent samples.
 */
const blurRegion = (
  frame: RedactFrame,
  rect: PixelRect,
  radius: number,
  data: Uint8ClampedArray,
): void => {
  const r = Math.max(1, Math.round(radius))
  const left = Math.max(0, rect.x - r)
  const top = Math.max(0, rect.y - r)
  const right = Math.min(frame.width, rect.x + rect.width + r)
  const bottom = Math.min(frame.height, rect.y + rect.height + r)
  const width = right - left
  const height = bottom - top
  if (width < 1 || height < 1) return
  const source = frame.data
  const window = 2 * r + 1
  for (let channel = 0; channel < 3; channel += 1) {
    const values = new Float32Array(width * height)
    for (let row = 0; row < height; row += 1) {
      for (let column = 0; column < width; column += 1) {
        const offset = ((top + row) * frame.width + (left + column)) * 4 + channel
        values[row * width + column] = source[offset] ?? 0
      }
    }
    // Horizontal sliding-window average with clamped edges. The output goes
    // to a second buffer so the window never reads values it just wrote.
    const horizontal = new Float32Array(width * height)
    for (let row = 0; row < height; row += 1) {
      let sum = 0
      for (let k = -r; k <= r; k += 1) {
        sum += values[row * width + clamp(k, 0, width - 1)] ?? 0
      }
      for (let column = 0; column < width; column += 1) {
        horizontal[row * width + column] = sum / window
        const remove = clamp(column - r, 0, width - 1)
        const add = clamp(column + r + 1, 0, width - 1)
        sum += (values[row * width + add] ?? 0) - (values[row * width + remove] ?? 0)
      }
    }
    // Vertical pass, again into a fresh buffer before writing the frame.
    const vertical = new Float32Array(width * height)
    for (let column = 0; column < width; column += 1) {
      let sum = 0
      for (let k = -r; k <= r; k += 1) {
        sum += horizontal[clamp(k, 0, height - 1) * width + column] ?? 0
      }
      for (let row = 0; row < height; row += 1) {
        vertical[row * width + column] = sum / window
        const remove = clamp(row - r, 0, height - 1)
        const add = clamp(row + r + 1, 0, height - 1)
        sum += (horizontal[add * width + column] ?? 0) - (horizontal[remove * width + column] ?? 0)
      }
    }
    for (let row = 0; row < height; row += 1) {
      const targetRow = top + row
      if (targetRow < rect.y || targetRow >= rect.y + rect.height) continue
      for (let column = 0; column < width; column += 1) {
        const targetColumn = left + column
        if (targetColumn < rect.x || targetColumn >= rect.x + rect.width) continue
        data[(targetRow * frame.width + targetColumn) * 4 + channel] = Math.round(
          vertical[row * width + column] ?? 0,
        )
      }
    }
  }
}

const pixelateRegion = (
  frame: RedactFrame,
  rect: PixelRect,
  blockSize: number,
  data: Uint8ClampedArray,
): void => {
  const block = Math.max(1, Math.round(blockSize))
  const source = frame.data
  for (let y = rect.y; y < rect.y + rect.height; y += block) {
    for (let x = rect.x; x < rect.x + rect.width; x += block) {
      const right = Math.min(rect.x + rect.width, x + block)
      const bottom = Math.min(rect.y + rect.height, y + block)
      let red = 0
      let green = 0
      let blue = 0
      let count = 0
      for (let row = y; row < bottom; row += 1) {
        for (let column = x; column < right; column += 1) {
          const offset = (row * frame.width + column) * 4
          red += source[offset] ?? 0
          green += source[offset + 1] ?? 0
          blue += source[offset + 2] ?? 0
          count += 1
        }
      }
      if (count === 0) continue
      const average = [Math.round(red / count), Math.round(green / count), Math.round(blue / count)]
      for (let row = y; row < bottom; row += 1) {
        for (let column = x; column < right; column += 1) {
          const offset = (row * frame.width + column) * 4
          data[offset] = average[0] ?? 0
          data[offset + 1] = average[1] ?? 0
          data[offset + 2] = average[2] ?? 0
        }
      }
    }
  }
}

const solidRegion = (
  rect: PixelRect,
  color: { readonly r: number; readonly g: number; readonly b: number },
  frame: RedactFrame,
  data: Uint8ClampedArray,
): void => {
  for (let row = rect.y; row < rect.y + rect.height; row += 1) {
    for (let column = rect.x; column < rect.x + rect.width; column += 1) {
      const offset = (row * frame.width + column) * 4
      data[offset] = color.r
      data[offset + 1] = color.g
      data[offset + 2] = color.b
    }
  }
}

/** Apply every region to a copy of the frame; the input frame is not changed. */
export const applyRedactions = (
  frame: RedactFrame,
  regions: ReadonlyArray<RedactRegion>,
  values: RedactValues,
): Uint8ClampedArray => {
  const data = new Uint8ClampedArray(frame.data)
  const color = parseHexColor(values.solidColor) ?? { r: 33, g: 29, b: 23 }
  for (const region of regions) {
    const rect = pixelRectOf(region, frame.width, frame.height)
    if (rect === undefined) continue
    if (values.tool === "blur") {
      blurRegion(frame, rect, values.blurRadius, data)
    } else if (values.tool === "pixelate") {
      pixelateRegion(frame, rect, values.blockSize, data)
    } else {
      solidRegion(rect, color, frame, data)
    }
  }
  return data
}

const outputNameFor = (value: string, fallback: string): string => {
  const cleaned = value.trim().replace(/[/\\]+/gu, "-")
  const candidate = cleaned.length > 0 ? cleaned : fallback
  return /\.png$/iu.test(candidate) ? candidate : `${candidate}.png`
}

export const toolLabel = (tool: RedactTool): string =>
  tool === "blur" ? "Blur" : tool === "pixelate" ? "Pixelate" : "Solid redaction"

/**
 * Draw the decoded image, replace the selected pixels and write a new PNG.
 * Exporting as PNG keeps the replacement exact; a lossy re-encode could smear
 * the boundary of a redaction.
 */
export const redactImageFile = async (
  file: File,
  values: RedactValues,
  regions: ReadonlyArray<RedactRegion>,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const normalized = regions
    .map((region) => normalizeRegion(region))
    .filter((region): region is RedactRegion => region !== undefined)
  if (normalized.length === 0) {
    imageInputError("Add at least one region before exporting.")
  }
  requireImageFile(file)
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    progress(40, "Drawing the image")
    guardCanvas(decoded.width, decoded.height)
    const canvas = createCanvas(decoded.width, decoded.height)
    const context = context2d(canvas, true)
    context.drawImage(decoded.source, 0, 0, decoded.width, decoded.height)
    const frame = context.getImageData(0, 0, decoded.width, decoded.height)
    progress(65, `Applying ${toolLabel(values.tool).toLowerCase()}`)
    const data = applyRedactions(
      { data: frame.data, width: decoded.width, height: decoded.height },
      normalized,
      values,
    )
    frame.data.set(data)
    context.putImageData(frame, 0, 0)
    abortIfNeeded(signal)
    progress(85, "Writing PNG")
    const blob = await canvasBlob(canvas, "image/png")
    const name = outputNameFor(values.outputName, "redacted.png")
    const output = new File([blob], name, { type: "image/png" })
    progress(100, "Done")
    return {
      primaryText: [
        `Redacted ${file.name}: ${normalized.length} region${normalized.length === 1 ? "" : "s"} with ${toolLabel(values.tool).toLowerCase()}.`,
        `${decoded.width} × ${decoded.height} px · ${fmt.bytes(file.size)} → ${fmt.bytes(output.size)} · ${name}`,
        "The PNG replaces the selected pixels; the original is untouched. Keep the PNG when you need an exact redaction, because a later lossy resize or JPEG export can smear the edge.",
      ].join("\n"),
      blocks: [
        B.file(name, "image/png", output),
        B.stats([
          ["Regions", String(normalized.length)],
          ["Effect", toolLabel(values.tool)],
          ["Dimensions", `${decoded.width} × ${decoded.height}`],
          ["Size", `${fmt.bytes(file.size)} → ${fmt.bytes(output.size)}`],
          ["Format", "PNG"],
          ["Output", name],
        ]),
        B.notice(
          "info",
          "Keep the exported PNG.",
          "The redaction is pixel data in this file. Re-encoding it as a lossy JPEG or resizing it again can blur the edge and may expose hints of the original content. The source image is never modified.",
        ),
      ],
    }
  } finally {
    decoded.close()
  }
}
