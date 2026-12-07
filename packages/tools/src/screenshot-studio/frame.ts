import { B, fmt, type Result } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  clamp,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  guardCanvas,
  inkFor,
  normalizeHexColor,
  requireImageFile,
  roundedRect,
  withSuffix,
} from "../_shared/image.ts"

/** Decorative device and window frames drawn around the screenshot. */
export const FRAME_KINDS = ["none", "browser", "laptop", "phone", "macos", "windows"] as const
export type FrameKind = (typeof FRAME_KINDS)[number]

export const isFrameKind = (value: string | undefined): value is FrameKind =>
  (FRAME_KINDS as ReadonlyArray<string>).includes(value ?? "")

const FRAME_LABELS: Readonly<Record<FrameKind, string>> = {
  none: "no frame",
  browser: "browser",
  laptop: "laptop",
  phone: "phone",
  macos: "macOS window",
  windows: "Windows window",
}

export const frameLabel = (frame: FrameKind): string => FRAME_LABELS[frame]

export interface FrameInput {
  readonly padding: number
  readonly background: string
  readonly caption: string
  readonly shadow: boolean
  readonly radius: number
  readonly frame: FrameKind
}

export interface FrameChrome {
  readonly top: number
  readonly side: number
  readonly bottom: number
  readonly radius: number
}

export interface FrameMetrics {
  readonly padding: number
  readonly radius: number
  readonly background: string
  readonly caption: string
  readonly frame: FrameKind
  readonly chrome: FrameChrome
  readonly fontSize: number
  readonly captionHeight: number
  readonly width: number
  readonly height: number
}

/** Chrome sizes scale with the screenshot so small previews keep their shape. */
const chromeFor = (frame: FrameKind, sourceWidth: number): FrameChrome => {
  const scale = clamp(sourceWidth / 900, 0.65, 1.4)
  const round = (value: number): number => Math.max(1, Math.round(value * scale))
  switch (frame) {
    case "browser":
      return { top: round(42), side: 1, bottom: 1, radius: round(10) }
    case "macos":
      return { top: round(34), side: 1, bottom: 1, radius: round(12) }
    case "windows":
      return { top: round(36), side: 1, bottom: 1, radius: round(8) }
    case "laptop":
      return { top: round(22), side: round(20), bottom: round(54), radius: round(18) }
    case "phone":
      return { top: round(34), side: round(16), bottom: round(34), radius: round(38) }
    case "none":
      return { top: 0, side: 0, bottom: 0, radius: 0 }
  }
}

/** The frozen layout math, shared by the live preview and the export. */
export const frameMetrics = (
  sourceWidth: number,
  sourceHeight: number,
  values: FrameInput,
): FrameMetrics => {
  const padding = Math.round(clamp(values.padding, 0, 160))
  const radius = Math.round(clamp(values.radius, 0, 64))
  const background = normalizeHexColor(values.background, "#F4F0E8")
  const caption = values.caption.trim()
  const frame = isFrameKind(values.frame) ? values.frame : "none"
  const chrome = chromeFor(frame, sourceWidth)
  const fontSize = Math.max(14, Math.min(28, Math.round(sourceWidth * 0.04)))
  const captionHeight = caption.length > 0 ? Math.round(fontSize * 1.5 + padding + 12) : 0
  const width = sourceWidth + padding * 2 + chrome.side * 2
  const height = sourceHeight + padding * 2 + captionHeight + chrome.top + chrome.bottom
  guardCanvas(width, height)
  return {
    padding,
    radius,
    background,
    caption,
    frame,
    chrome,
    fontSize,
    captionHeight,
    width,
    height,
  }
}

export const frameReceipt = (file: File, metrics: FrameMetrics, shadow: boolean): string => {
  const frame = metrics.frame === "none" ? "" : ` in a ${frameLabel(metrics.frame)} frame`
  const caption = metrics.caption.length > 0 ? ` and the caption “${metrics.caption}”` : ""
  return `Framed ${file.name} at ${metrics.width}×${metrics.height} with ${metrics.padding}px padding${frame}${caption}${shadow ? " and a soft shadow" : ""}.`
}

interface ChromeRect {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const drawDots = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  colors: ReadonlyArray<string>,
): void => {
  colors.forEach((color, index) => {
    context.beginPath()
    context.arc(x + index * radius * 3, y, radius, 0, Math.PI * 2)
    context.fillStyle = color
    context.fill()
  })
}

const drawWindowChrome = (
  context: CanvasRenderingContext2D,
  metrics: FrameMetrics,
  sourceWidth: number,
  sourceHeight: number,
): ChromeRect => {
  const { padding, chrome, frame } = metrics
  const x = padding
  const y = padding
  const width = sourceWidth + chrome.side * 2
  const height = sourceHeight + chrome.top + chrome.bottom
  const scale = clamp(sourceWidth / 900, 0.65, 1.4)

  if (frame === "none") return { x, y, width, height }

  if (frame === "laptop") {
    context.save()
    roundedRect(context, x, y, width, height - chrome.bottom, chrome.radius)
    context.fillStyle = "#2B2926"
    context.fill()
    context.restore()

    // The screen bezel: a thin dark border around the screenshot.
    const bezel = Math.max(2, Math.round(4 * scale))
    roundedRect(
      context,
      x + bezel,
      y + bezel,
      width - bezel * 2,
      sourceHeight + chrome.top + chrome.bottom * 0.18 - bezel * 2,
      Math.max(2, chrome.radius - bezel),
    )
    context.fillStyle = "#11100E"
    context.fill()

    // Camera dot in the top bezel.
    context.beginPath()
    context.arc(x + width / 2, y + chrome.top / 2, Math.max(1.5, 2.2 * scale), 0, Math.PI * 2)
    context.fillStyle = "#4A4640"
    context.fill()

    // The base and its foot.
    const baseHeight = Math.max(8, Math.round(12 * scale))
    const baseY = y + height - chrome.bottom + baseHeight
    roundedRect(context, x - 18 * scale, baseY, width + 36 * scale, baseHeight, baseHeight / 2)
    context.fillStyle = "#C9C2B6"
    context.fill()
    roundedRect(
      context,
      x - 18 * scale,
      baseY + baseHeight,
      width + 36 * scale,
      Math.max(3, Math.round(4 * scale)),
      baseHeight / 2,
    )
    context.fillStyle = "#8D8578"
    context.fill()
    return { x: x + chrome.side, y: y + chrome.top, width: sourceWidth, height: sourceHeight }
  }

  if (frame === "phone") {
    context.save()
    roundedRect(context, x, y, width, height, chrome.radius)
    context.fillStyle = "#1E1C19"
    context.fill()
    context.restore()

    // Notch and home indicator.
    const notchWidth = Math.min(width * 0.32, 120 * scale)
    const notchHeight = Math.max(4, Math.round(7 * scale))
    roundedRect(
      context,
      x + width / 2 - notchWidth / 2,
      y + chrome.top / 2 - notchHeight / 2,
      notchWidth,
      notchHeight,
      notchHeight / 2,
    )
    context.fillStyle = "#3A3732"
    context.fill()
    const indicatorWidth = Math.min(width * 0.3, 110 * scale)
    roundedRect(
      context,
      x + width / 2 - indicatorWidth / 2,
      y + height - chrome.bottom / 2 - Math.round(2 * scale),
      indicatorWidth,
      Math.max(2, Math.round(3 * scale)),
      2,
    )
    context.fillStyle = "#5A554D"
    context.fill()
    return { x: x + chrome.side, y: y + chrome.top, width: sourceWidth, height: sourceHeight }
  }

  // Browser, macOS and Windows windows share a light title bar.
  context.save()
  roundedRect(context, x, y, width, height, chrome.radius)
  context.fillStyle = "#FBF8F2"
  context.fill()
  context.restore()
  context.save()
  roundedRect(context, x, y, width, height, chrome.radius)
  context.clip()
  context.fillStyle = "#EDE7DB"
  context.fillRect(x, y, width, chrome.top)
  context.restore()
  context.strokeStyle = "rgba(33, 29, 23, 0.18)"
  context.lineWidth = 1
  context.beginPath()
  context.moveTo(x, y + chrome.top + 0.5)
  context.lineTo(x + width, y + chrome.top + 0.5)
  context.stroke()

  const dotY = y + chrome.top / 2
  const dotRadius = Math.max(2.5, Math.round(4 * scale))
  if (frame === "browser") {
    drawDots(context, x + 18 * scale + dotRadius, dotY, dotRadius, [
      "#E06C5A",
      "#E2B34C",
      "#6FB27F",
    ])
    const addressX = x + chrome.top * 2
    const addressY = y + chrome.top * 0.28
    const addressHeight = chrome.top * 0.44
    roundedRect(
      context,
      addressX,
      addressY,
      Math.max(24, width - (addressX - x) - 18 * scale),
      addressHeight,
      addressHeight / 2,
    )
    context.fillStyle = "#FFFFFF"
    context.fill()
    context.strokeStyle = "rgba(33, 29, 23, 0.16)"
    context.stroke()
    // A small padlock mark at the left of the address bar.
    context.strokeStyle = "rgba(33, 29, 23, 0.4)"
    context.lineWidth = Math.max(1, 1.2 * scale)
    context.beginPath()
    context.arc(
      addressX + addressHeight * 0.5,
      addressY + addressHeight * 0.46,
      addressHeight * 0.15,
      0,
      Math.PI * 2,
    )
    context.stroke()
  } else if (frame === "macos") {
    drawDots(context, x + 18 * scale + dotRadius, dotY, dotRadius, [
      "#E06C5A",
      "#E2B34C",
      "#6FB27F",
    ])
  } else {
    // Windows: minimize, maximize and close glyphs at the right.
    const glyph = Math.max(4, Math.round(5 * scale))
    const right = x + width - 18 * scale
    context.strokeStyle = "rgba(33, 29, 23, 0.55)"
    context.lineWidth = Math.max(1, 1.2 * scale)
    context.beginPath()
    context.moveTo(right - glyph * 4, dotY)
    context.lineTo(right - glyph * 2.6, dotY)
    context.stroke()
    context.strokeRect(right - glyph * 1.4, dotY - glyph * 0.5, glyph, glyph)
    context.beginPath()
    context.moveTo(right + glyph * 0.2, dotY - glyph * 0.5)
    context.lineTo(right + glyph * 1.4, dotY + glyph * 0.5)
    context.moveTo(right + glyph * 1.4, dotY - glyph * 0.5)
    context.lineTo(right + glyph * 0.2, dotY + glyph * 0.5)
    context.stroke()
  }

  return { x: x + chrome.side, y: y + chrome.top, width: sourceWidth, height: sourceHeight }
}

export const frameImageFile = async (
  file: File,
  values: FrameInput,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  requireImageFile(file)
  progress?.(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    const metrics = frameMetrics(decoded.width, decoded.height, values)
    if (signal !== undefined) abortIfNeeded(signal)
    progress?.(40, "Framing the image")
    const canvas = createCanvas(metrics.width, metrics.height)
    const context = context2d(canvas)
    context.fillStyle = metrics.background
    context.fillRect(0, 0, metrics.width, metrics.height)

    const image = drawWindowChrome(context, metrics, decoded.width, decoded.height)
    if (values.shadow) {
      context.save()
      context.shadowColor = "rgba(33, 29, 23, 0.3)"
      context.shadowBlur = Math.round(Math.max(12, Math.min(metrics.width, metrics.height) * 0.045))
      context.shadowOffsetY = Math.round(Math.max(4, metrics.padding * 0.25))
      roundedRect(context, image.x, image.y, image.width, image.height, metrics.radius)
      context.fillStyle = "#FFFFFF"
      context.fill()
      context.restore()
    }

    context.save()
    roundedRect(context, image.x, image.y, image.width, image.height, metrics.radius)
    context.clip()
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    context.drawImage(decoded.source, image.x, image.y, decoded.width, decoded.height)
    context.restore()

    if (metrics.caption.length > 0) {
      let fontSize = metrics.fontSize
      context.font = `600 ${fontSize}px "Public Sans", system-ui, sans-serif`
      const available = metrics.width - metrics.padding * 2
      let measured = context.measureText(metrics.caption).width
      while (measured > available && fontSize > 10) {
        fontSize -= 1
        context.font = `600 ${fontSize}px "Public Sans", system-ui, sans-serif`
        measured = context.measureText(metrics.caption).width
      }
      context.fillStyle = inkFor(metrics.background)
      context.textAlign = "center"
      context.textBaseline = "middle"
      context.fillText(
        metrics.caption,
        metrics.width / 2,
        image.y + decoded.height + metrics.chrome.bottom + metrics.captionHeight / 2,
      )
    }

    if (signal !== undefined) abortIfNeeded(signal)
    progress?.(80, "Encoding PNG")
    const encoded = await encodeCanvas(canvas, "png")
    const name = withSuffix(file.name, "-framed", encoded.extension)
    const output = new File([encoded.blob], name, { type: encoded.mime })
    progress?.(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, output),
        B.stats([
          ["Source", `${decoded.width} × ${decoded.height} px · ${fmt.bytes(file.size)}`],
          [
            "Frame",
            `${frameLabel(metrics.frame)} · ${metrics.width} × ${metrics.height} px · ${metrics.padding}px padding`,
          ],
          ["Caption", metrics.caption.length > 0 ? metrics.caption : "none"],
          ["Output", `${name} · ${fmt.bytes(output.size)}`],
        ]),
      ],
      primaryText: frameReceipt(file, metrics, values.shadow),
    }
  } finally {
    decoded.close()
  }
}
