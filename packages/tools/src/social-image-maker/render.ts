import type { ValuesOf } from "@liteutils/toolkit"
import { clamp, normalizeHexColor, withSuffix, type DecodedImage } from "../_shared/image.ts"
import type { meta } from "./meta.ts"

export type SocialValues = ValuesOf<typeof meta.fields>
export type ImageFit = SocialValues["fit"]

const DEFAULT_BACKGROUND = "#1D2B53"
const DEFAULT_BACKGROUND_END = "#3D5A80"
const DEFAULT_TEXT = "#F4F0E8"
const SYSTEM_FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'

export interface ImagePlacement {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/** Cover fills and crops; contain keeps the whole image inside the frame. */
export const imagePlacement = (
  sourceWidth: number,
  sourceHeight: number,
  width: number,
  height: number,
  fit: ImageFit,
): ImagePlacement => {
  const safeWidth = Math.max(1, sourceWidth)
  const safeHeight = Math.max(1, sourceHeight)
  const scale =
    fit === "contain"
      ? Math.min(width / safeWidth, height / safeHeight)
      : Math.max(width / safeWidth, height / safeHeight)
  const drawWidth = Math.max(1, Math.round(safeWidth * scale))
  const drawHeight = Math.max(1, Math.round(safeHeight * scale))
  return {
    x: Math.round((width - drawWidth) / 2),
    y: Math.round((height - drawHeight) / 2),
    width: drawWidth,
    height: drawHeight,
  }
}

const splitLongWord = (
  word: string,
  maxWidth: number,
  measure: (value: string) => number,
): ReadonlyArray<string> => {
  const pieces: Array<string> = []
  let current = ""
  for (const character of Array.from(word)) {
    const next = `${current}${character}`
    if (current.length > 0 && measure(next) > maxWidth) {
      pieces.push(current)
      current = character
    } else {
      current = next
    }
  }
  if (current.length > 0) pieces.push(current)
  return pieces.length > 0 ? pieces : [word]
}

/**
 * Greedy word wrapping with explicit line breaks and a character fallback for
 * a single word wider than the text box. The measure callback keeps this pure
 * enough to test without a canvas.
 */
export const wrapText = (
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): ReadonlyArray<string> => {
  const normal = text.replace(/\r\n?/gu, "\n")
  if (normal.trim().length === 0) return []
  if (!Number.isFinite(maxWidth) || maxWidth < 1) return [normal.trim()]
  const lines: Array<string> = []
  for (const paragraph of normal.split("\n")) {
    const trimmed = paragraph.trim()
    if (trimmed.length === 0) {
      lines.push("")
      continue
    }
    let current = ""
    for (const word of trimmed.split(/\s+/u)) {
      const pieces = measure(word) > maxWidth ? splitLongWord(word, maxWidth, measure) : [word]
      for (const piece of pieces) {
        if (current.length === 0) {
          current = piece
          continue
        }
        const candidate = `${current} ${piece}`
        if (measure(candidate) <= maxWidth) {
          current = candidate
        } else {
          lines.push(current)
          current = piece
        }
      }
    }
    if (current.length > 0) lines.push(current)
  }
  return lines
}

/** A CSS-style angle converted to a canvas gradient line through the centre. */
export const gradientLine = (
  width: number,
  height: number,
  angle: number,
): { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number } => {
  const radians = (angle * Math.PI) / 180
  const dx = Math.sin(radians)
  const dy = -Math.cos(radians)
  const length = Math.abs(width * dx) + Math.abs(height * dy)
  const halfX = (dx * length) / 2
  const halfY = (dy * length) / 2
  const centerX = width / 2
  const centerY = height / 2
  return {
    x0: centerX - halfX,
    y0: centerY - halfY,
    x1: centerX + halfX,
    y1: centerY + halfY,
  }
}

export interface TypeMetrics {
  readonly padding: number
  readonly headlineSize: number
  readonly sublineSize: number
  readonly headlineLeading: number
  readonly sublineLeading: number
  readonly gap: number
}

/** Type sizes follow the shorter side, so wide and tall frames stay legible. */
export const typeMetrics = (
  width: number,
  height: number,
  values: Pick<SocialValues, "fontScale" | "padding">,
): TypeMetrics => {
  const base = Math.min(width, height)
  const scale = clamp(values.fontScale, 50, 200) / 100
  const padding = Math.max(4, Math.round(base * (clamp(values.padding, 2, 16) / 100)))
  const headlineSize = Math.max(12, Math.round(base * 0.105 * scale))
  const sublineSize = Math.max(10, Math.round(headlineSize * 0.42))
  return {
    padding,
    headlineSize,
    sublineSize,
    headlineLeading: Math.max(headlineSize, Math.round(headlineSize * 1.12)),
    sublineLeading: Math.max(sublineSize, Math.round(sublineSize * 1.35)),
    gap: Math.round(headlineSize * 0.22),
  }
}

export const paintBackground = (
  context: CanvasRenderingContext2D,
  values: SocialValues,
  width: number,
  height: number,
): void => {
  const start = normalizeHexColor(values.background, DEFAULT_BACKGROUND)
  if (values.backgroundStyle === "solid") {
    context.fillStyle = start
    context.fillRect(0, 0, width, height)
    return
  }
  const end = normalizeHexColor(values.backgroundEnd, DEFAULT_BACKGROUND_END)
  const line = gradientLine(width, height, values.angle)
  const gradient = context.createLinearGradient(line.x0, line.y0, line.x1, line.y1)
  gradient.addColorStop(0, start)
  gradient.addColorStop(1, end)
  context.fillStyle = gradient
  context.fillRect(0, 0, width, height)
}

const drawText = (
  context: CanvasRenderingContext2D,
  values: SocialValues,
  width: number,
  height: number,
): void => {
  const headline = values.headline.trim()
  const subline = values.subline.trim()
  if (headline.length === 0 && subline.length === 0) return

  const metrics = typeMetrics(width, height, values)
  const maxWidth = Math.max(1, width - metrics.padding * 2)
  context.fillStyle = normalizeHexColor(values.textColor, DEFAULT_TEXT)
  context.textAlign = values.align
  context.textBaseline = "top"

  context.font = `700 ${metrics.headlineSize}px ${SYSTEM_FONT}`
  const headlineLines = wrapText(headline, maxWidth, (value) => context.measureText(value).width)
  context.font = `500 ${metrics.sublineSize}px ${SYSTEM_FONT}`
  const sublineLines = wrapText(subline, maxWidth, (value) => context.measureText(value).width)

  const headlineHeight = headlineLines.length * metrics.headlineLeading
  const sublineHeight = sublineLines.length * metrics.sublineLeading
  const gap =
    headlineLines.length > 0 && sublineLines.length > 0 && metrics.gap > 0 ? metrics.gap : 0
  const totalHeight = headlineHeight + gap + sublineHeight
  const startY =
    values.vertical === "top"
      ? metrics.padding
      : values.vertical === "bottom"
        ? Math.max(metrics.padding, height - metrics.padding - totalHeight)
        : Math.max(metrics.padding, (height - totalHeight) / 2)
  const x =
    values.align === "center"
      ? width / 2
      : values.align === "right"
        ? width - metrics.padding
        : metrics.padding

  let y = startY
  if (headlineLines.length > 0) {
    context.font = `700 ${metrics.headlineSize}px ${SYSTEM_FONT}`
    for (const line of headlineLines) {
      if (line.length > 0) context.fillText(line, x, y)
      y += metrics.headlineLeading
    }
  }
  y += gap
  if (sublineLines.length > 0) {
    context.font = `500 ${metrics.sublineSize}px ${SYSTEM_FONT}`
    for (const line of sublineLines) {
      if (line.length > 0) context.fillText(line, x, y)
      y += metrics.sublineLeading
    }
  }
}

export const drawSocialImage = (
  context: CanvasRenderingContext2D,
  values: SocialValues,
  width: number,
  height: number,
  image?: DecodedImage,
): void => {
  paintBackground(context, values, width, height)
  if (image !== undefined) {
    const placement = imagePlacement(image.width, image.height, width, height, values.fit)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    context.drawImage(image.source, placement.x, placement.y, placement.width, placement.height)
    const overlay = clamp(values.overlay, 0, 80) / 100
    if (overlay > 0) {
      context.fillStyle = `rgba(12, 16, 24, ${overlay})`
      context.fillRect(0, 0, width, height)
    }
  }
  drawText(context, values, width, height)
}

export const backgroundDescription = (values: SocialValues): string => {
  const start = normalizeHexColor(values.background, DEFAULT_BACKGROUND)
  if (values.backgroundStyle === "solid") return `Solid ${start}`
  const end = normalizeHexColor(values.backgroundEnd, DEFAULT_BACKGROUND_END)
  return `Gradient ${start} → ${end} at ${Math.round(values.angle)}°`
}

/** A platform preset names the file; a supplied photo keeps its stem. */
export const socialOutputName = (presetSlug: string, sourceName?: string): string =>
  sourceName === undefined ? `${presetSlug}.png` : withSuffix(sourceName, `-${presetSlug}`, "png")
