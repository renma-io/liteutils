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

export interface FrameInput {
  readonly padding: number
  readonly background: string
  readonly caption: string
  readonly shadow: boolean
  readonly radius: number
}

export interface FrameMetrics {
  readonly padding: number
  readonly radius: number
  readonly background: string
  readonly caption: string
  readonly fontSize: number
  readonly captionHeight: number
  readonly width: number
  readonly height: number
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
  const fontSize = Math.max(14, Math.min(28, Math.round(sourceWidth * 0.04)))
  const captionHeight = caption.length > 0 ? Math.round(fontSize * 1.5 + padding + 12) : 0
  const width = sourceWidth + padding * 2
  const height = sourceHeight + padding * 2 + captionHeight
  guardCanvas(width, height)
  return { padding, radius, background, caption, fontSize, captionHeight, width, height }
}

export const frameReceipt = (file: File, metrics: FrameMetrics, shadow: boolean): string =>
  `Framed ${file.name} at ${metrics.width}×${metrics.height} with ${metrics.padding}px padding${metrics.caption.length > 0 ? ` and the caption “${metrics.caption}”` : ""}${shadow ? " and a soft shadow" : ""}.`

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

    const imageX = metrics.padding
    const imageY = metrics.padding
    if (values.shadow) {
      context.save()
      context.shadowColor = "rgba(33, 29, 23, 0.3)"
      context.shadowBlur = Math.round(Math.max(12, Math.min(metrics.width, metrics.height) * 0.045))
      context.shadowOffsetY = Math.round(Math.max(4, metrics.padding * 0.25))
      roundedRect(context, imageX, imageY, decoded.width, decoded.height, metrics.radius)
      context.fillStyle = "#FFFFFF"
      context.fill()
      context.restore()
    }

    context.save()
    roundedRect(context, imageX, imageY, decoded.width, decoded.height, metrics.radius)
    context.clip()
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    context.drawImage(decoded.source, imageX, imageY, decoded.width, decoded.height)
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
        imageY + decoded.height + metrics.captionHeight / 2,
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
          ["Frame", `${metrics.width} × ${metrics.height} px · ${metrics.padding}px padding`],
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
