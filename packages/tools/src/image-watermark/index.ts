import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasFromImage,
  catchImageInput,
  clamp,
  context2d,
  decodeImage,
  encodeCanvas,
  formatForFile,
  ImageInputError,
  type ImageRgb,
  inspectImageDimensions,
  relativeLuminance,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"

type WatermarkValues = ValuesOf<typeof meta.fields>

/** The frozen initial font size: a percentage of the shorter side, at least 12 px. */
export const watermarkFontSize = (shortestSide: number, sizePercent: number): number =>
  Math.max(12, Math.round(shortestSide * (clamp(sizePercent, 1, 20) / 100)))

export const watermarkInk = (average: ImageRgb): string =>
  relativeLuminance(average) > 0.45 ? "#211D17" : "#F4F0E8"

export const watermarkPosition = (input: {
  readonly width: number
  readonly height: number
  readonly textWidth: number
  readonly textHeight: number
  readonly padding: number
  readonly corner: string
}): { readonly x: number; readonly y: number } => {
  const { width, height, textWidth, textHeight, padding, corner } = input
  return {
    x:
      corner === "bottom-left" || corner === "top-left"
        ? padding
        : corner === "center"
          ? Math.round((width - textWidth) / 2)
          : Math.round(width - padding - textWidth),
    y:
      corner === "top-left" || corner === "top-right"
        ? padding
        : corner === "center"
          ? Math.round((height - textHeight) / 2)
          : Math.round(height - padding - textHeight),
  }
}

const stamp = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: WatermarkValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0]
  if (file === undefined) throw new ImageInputError("Choose an image to watermark.")
  requireImageFile(file)
  const text = input.values.text.trim()
  if (text.length === 0) throw new ImageInputError("Add watermark text first.")
  const opacity = clamp(input.values.opacity, 1, 100) / 100
  const corner = input.values.corner
  const sizePercent = clamp(input.values.size, 1, 20) / 100
  abortIfNeeded(signal)
  progress(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    abortIfNeeded(signal)
    progress(35, "Measuring text")
    const canvas = canvasFromImage(decoded, decoded.width, decoded.height)
    const context = context2d(canvas, true)
    const shortestSide = Math.min(decoded.width, decoded.height)
    let fontSize = watermarkFontSize(shortestSide, input.values.size)
    const padding = Math.max(8, Math.round(shortestSide * 0.04))
    const maxWidth = Math.max(1, decoded.width - padding * 2)
    context.font = `700 ${fontSize}px "Public Sans", system-ui, sans-serif`
    let metrics = context.measureText(text)
    if (metrics.width > maxWidth) {
      fontSize = Math.max(8, Math.floor((fontSize * maxWidth) / metrics.width))
      context.font = `700 ${fontSize}px "Public Sans", system-ui, sans-serif`
      metrics = context.measureText(text)
    }
    const textWidth = metrics.width
    const textHeight = fontSize
    const position = watermarkPosition({
      width: decoded.width,
      height: decoded.height,
      textWidth,
      textHeight,
      padding,
      corner,
    })
    const sampleX = clamp(position.x, 0, Math.max(0, decoded.width - 1))
    const sampleY = clamp(position.y, 0, Math.max(0, decoded.height - 1))
    const sampleWidth = Math.max(1, Math.min(Math.round(textWidth), decoded.width - sampleX))
    const sampleHeight = Math.max(1, Math.min(textHeight, decoded.height - sampleY))
    const sample = context.getImageData(sampleX, sampleY, sampleWidth, sampleHeight).data
    let red = 0
    let green = 0
    let blue = 0
    let pixels = 0
    for (let index = 0; index < sample.length; index += 4) {
      red += sample[index] ?? 0
      green += sample[index + 1] ?? 0
      blue += sample[index + 2] ?? 0
      pixels += 1
    }
    const average = {
      r: pixels === 0 ? 0 : red / pixels,
      g: pixels === 0 ? 0 : green / pixels,
      b: pixels === 0 ? 0 : blue / pixels,
    }
    const color = watermarkInk(average)
    abortIfNeeded(signal)
    progress(65, "Stamping text")
    context.save()
    context.globalAlpha = opacity
    context.fillStyle = color
    context.textBaseline = "top"
    context.shadowColor =
      color === "#211D17" ? "rgba(244, 240, 232, 0.6)" : "rgba(33, 29, 23, 0.55)"
    context.shadowBlur = Math.max(2, fontSize * 0.12)
    context.fillText(text, position.x, position.y)
    context.restore()
    context.textBaseline = "alphabetic"
    const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
    const name = withSuffix(file.name, "-watermark", encoded.extension)
    progress(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, new File([encoded.blob], name, { type: encoded.mime })),
        B.stats([
          ["Position", corner.replace("-", " ")],
          ["Opacity", `${Math.round(opacity * 100)}%`],
          ["Text size", `${Math.round(fontSize)} px`],
        ]),
      ],
      primaryText: `Stamped “${text}” on ${file.name} at ${corner.replace("-", " ")}, ${Math.round(opacity * 100)}% opacity.`,
    }
  } finally {
    decoded.close()
  }
}

/**
 * Text stamping measures the browser's fonts, so the port runs on the main
 * thread. The frozen fitting loop, sampled ink colour and shadow are kept.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not stamp this image", async () =>
      stamp(input, ctx.progress, ctx.signal),
    ),
})
