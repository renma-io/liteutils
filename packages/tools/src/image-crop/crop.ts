import { B, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  clamp,
  context2d,
  createCanvas,
  decodeImage,
  encodeCanvas,
  formatForFile,
  guardCanvas,
  requireImageFile,
  withSuffix,
} from "../_shared/image.ts"
import { meta } from "./meta.ts"

export type CropValues = ValuesOf<typeof meta.fields>

/** The geometry functions take the three stored values, not the whole field set. */
export interface CropInput {
  readonly ratio: string
  readonly offsetX: number
  readonly offsetY: number
  readonly mode?: "crop" | "edit"
  readonly rotate?: number
  readonly brightness?: number
  readonly contrast?: number
  readonly saturation?: number
}

export interface CropRatio {
  readonly width: number
  readonly height: number
  readonly value: number
}

export interface CropGeometry {
  readonly width: number
  readonly height: number
  readonly left: number
  readonly top: number
  readonly ratio: CropRatio
}

const DEFAULT_RATIO: CropRatio = { width: 1, height: 1, value: 1 }

/** Parse the ratio label the frozen select offered, or reject a bad one. */
export const parseRatio = (label: string): CropRatio => {
  if (label.trim() === "original") return { width: 0, height: 0, value: 0 }
  const parts = label.split(":").map((part) => Number.parseFloat(part.trim()))
  const width = parts[0]
  const height = parts[1]
  if (
    width === undefined ||
    height === undefined ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error("Choose a valid crop ratio.")
  }
  return { width, height, value: width / height }
}

/** The crop box, with the frozen integer rounding and offset behaviour. */
export const cropGeometry = (width: number, height: number, values: CropInput): CropGeometry => {
  const parsedRatio = parseRatio(values.ratio)
  const ratio =
    parsedRatio.value > 0 ? parsedRatio : { width, height, value: width / Math.max(1, height) }
  const imageRatio = width / height
  const cropWidth =
    imageRatio >= ratio.value ? Math.min(width, Math.round(height * ratio.value)) : width
  const cropHeight =
    imageRatio >= ratio.value ? height : Math.min(height, Math.round(width / ratio.value))
  guardCanvas(cropWidth, cropHeight)
  const offsetX = clamp(values.offsetX, 0, 100) / 100
  const offsetY = clamp(values.offsetY, 0, 100) / 100
  const left = Math.min(width - cropWidth, Math.round((width - cropWidth) * offsetX))
  const top = Math.min(height - cropHeight, Math.round((height - cropHeight) * offsetY))
  return { width: cropWidth, height: cropHeight, left, top, ratio }
}

/** The fractions the live preview uses; the box is inside the image box. */
export const cropFrame = (
  width: number,
  height: number,
  values: CropInput,
): {
  readonly left: string
  readonly top: string
  readonly width: string
  readonly height: string
} => {
  const geometry = cropGeometry(width, height, values)
  return {
    left: `${(geometry.left / width) * 100}%`,
    top: `${(geometry.top / height) * 100}%`,
    width: `${(geometry.width / width) * 100}%`,
    height: `${(geometry.height / height) * 100}%`,
  }
}

export const cropReceipt = (
  file: File,
  source: { readonly width: number; readonly height: number },
  geometry: CropGeometry,
  values: CropInput,
): string =>
  `Cropped ${file.name} from ${source.width}×${source.height} to ${geometry.width}×${geometry.height} (${values.ratio}) at ${Math.round(clamp(values.offsetX, 0, 100))}% / ${Math.round(clamp(values.offsetY, 0, 100))}% offset.`

/** The bounding box of a rotated crop; copied from the standalone rotate job. */
export const rotatedSize = (
  width: number,
  height: number,
  angle: number,
): { readonly width: number; readonly height: number } => {
  const radians = (angle * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  return {
    width: Math.max(1, Math.round(width * cos + height * sin)),
    height: Math.max(1, Math.round(width * sin + height * cos)),
  }
}

/**
 * Brightness, contrast and saturation on straight RGBA. Pure and allocation
 * free, so the workspace test can verify the exact pixel rule.
 */
export const adjustPixels = (
  data: Uint8ClampedArray,
  brightness: number,
  contrast: number,
  saturation: number,
): void => {
  const b = clamp(brightness, -100, 100) * 2.55
  const c = clamp(contrast, -100, 100) * 2.55
  const contrastFactor = (259 * (c + 255)) / (255 * (259 - c))
  const sat = 1 + clamp(saturation, -100, 100) / 100
  for (let offset = 0; offset + 3 < data.length; offset += 4) {
    let red = (data[offset] ?? 0) + b
    let green = (data[offset + 1] ?? 0) + b
    let blue = (data[offset + 2] ?? 0) + b
    red = contrastFactor * (red - 128) + 128
    green = contrastFactor * (green - 128) + 128
    blue = contrastFactor * (blue - 128) + 128
    const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue
    data[offset] = Math.max(0, Math.min(255, Math.round(luma + (red - luma) * sat)))
    data[offset + 1] = Math.max(0, Math.min(255, Math.round(luma + (green - luma) * sat)))
    data[offset + 2] = Math.max(0, Math.min(255, Math.round(luma + (blue - luma) * sat)))
  }
}

export const cropImageFile = async (
  file: File,
  values: CropInput,
  progress?: (pct: number, stage: string) => void,
  signal?: AbortSignal,
): Promise<Result> => {
  requireImageFile(file)
  if (signal !== undefined) abortIfNeeded(signal)
  progress?.(10, "Reading image")
  const decoded = await decodeImage(file)
  try {
    const geometry = cropGeometry(decoded.width, decoded.height, values)
    if (signal !== undefined) abortIfNeeded(signal)
    progress?.(45, "Drawing crop")
    const canvas = createCanvas(geometry.width, geometry.height)
    const context = context2d(canvas)
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    context.drawImage(
      decoded.source,
      geometry.left,
      geometry.top,
      geometry.width,
      geometry.height,
      0,
      0,
      geometry.width,
      geometry.height,
    )
    const edit = values.mode === "edit"
    const angle = clamp(values.rotate ?? 0, -180, 180)
    const brightness = clamp(values.brightness ?? 0, -100, 100)
    const contrast = clamp(values.contrast ?? 0, -100, 100)
    const saturation = clamp(values.saturation ?? 0, -100, 100)
    const adjusted = brightness !== 0 || contrast !== 0 || saturation !== 0
    let resultCanvas = canvas
    if (edit && angle !== 0) {
      progress?.(66, "Rotating image")
      const size = rotatedSize(geometry.width, geometry.height, angle)
      guardCanvas(size.width, size.height)
      const rotated = createCanvas(size.width, size.height)
      const rotatedContext = context2d(rotated)
      rotatedContext.translate(size.width / 2, size.height / 2)
      rotatedContext.rotate((angle * Math.PI) / 180)
      rotatedContext.drawImage(canvas, -geometry.width / 2, -geometry.height / 2)
      resultCanvas = rotated
    }
    if (edit && adjusted) {
      progress?.(72, "Adjusting colours")
      const context = context2d(resultCanvas, true)
      const frame = context.getImageData(0, 0, resultCanvas.width, resultCanvas.height)
      adjustPixels(frame.data, brightness, contrast, saturation)
      context.putImageData(frame, 0, 0)
    }
    progress?.(80, "Encoding image")
    const encoded = await encodeCanvas(resultCanvas, formatForFile(file), 0.92)
    const suffix = edit ? "-edit" : `-crop-${values.ratio.replace(":", "x")}`
    const name = withSuffix(file.name, suffix, encoded.extension)
    const output = new File([encoded.blob], name, { type: encoded.mime })
    const size = { width: resultCanvas.width, height: resultCanvas.height }
    const text = edit
      ? `Edited ${file.name} to ${size.width}×${size.height}${angle === 0 ? "" : `, rotated ${angle}°`}${adjusted ? `, brightness ${brightness}%, contrast ${contrast}%, saturation ${saturation}%` : ""}.`
      : cropReceipt(file, decoded, geometry, values)
    progress?.(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, output),
        B.stats([
          ["Source", `${decoded.width} × ${decoded.height} px · ${fmt.bytes(file.size)}`],
          ["Crop", `${geometry.width} × ${geometry.height} px · ${values.ratio}`],
          ["Offset", `${Math.round(values.offsetX)}% / ${Math.round(values.offsetY)}%`],
          ...(edit
            ? ([["Edit", `${angle}° · ${brightness}% / ${contrast}% / ${saturation}%`]] as const)
            : []),
          ["Output", `${size.width} × ${size.height} px · ${name} · ${fmt.bytes(output.size)}`],
        ]),
      ],
      primaryText: text,
    }
  } finally {
    decoded.close()
  }
}
