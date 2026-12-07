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
  const ratio = parseRatio(values.ratio)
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
    progress?.(80, "Encoding image")
    const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
    const name = withSuffix(file.name, `-crop-${values.ratio.replace(":", "x")}`, encoded.extension)
    const output = new File([encoded.blob], name, { type: encoded.mime })
    const text = cropReceipt(file, decoded, geometry, values)
    progress?.(100, "Done")
    return {
      blocks: [
        B.file(name, encoded.mime, output),
        B.stats([
          ["Source", `${decoded.width} × ${decoded.height} px · ${fmt.bytes(file.size)}`],
          ["Crop", `${geometry.width} × ${geometry.height} px · ${values.ratio}`],
          ["Offset", `${Math.round(values.offsetX)}% / ${Math.round(values.offsetY)}%`],
          ["Output", `${name} · ${fmt.bytes(output.size)}`],
        ]),
      ],
      primaryText: text,
    }
  } finally {
    decoded.close()
  }
}
