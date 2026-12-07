import {
  clamp,
  fileStem,
  imageInputError,
  normalizeHexColor,
  roundedRect,
} from "../_shared/image.ts"
import { sanitizeFileName } from "../_shared/zip.ts"

/**
 * Pure geometry and drawing for the image-transform job.
 *
 * The crop and rotation rules mirror the frozen `image-crop` and
 * `image-rotate` pages: the largest centred window for a ratio, and a rotated
 * bounding box rounded to whole pixels. Every canvas starts transparent and
 * every result is encoded as PNG, so alpha survives crops, rotations, frames
 * and corner masks.
 */

export type TransformOperation = "crop" | "rotate" | "frame" | "round"
export type CropShape = "rectangle" | "circle"
export type FlipDirection = "none" | "h" | "v" | "both"

export interface TransformValues {
  readonly operation: TransformOperation
  readonly ratio: string
  readonly cropShape: CropShape
  readonly cropX: number
  readonly cropY: number
  readonly angle: number
  readonly flip: FlipDirection
  readonly borderWidth: number
  readonly borderColor: string
  readonly radius: number
}

export interface CropRatio {
  readonly width: number
  readonly height: number
}

export interface CropPlan {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

export interface TransformPlan {
  readonly operation: TransformOperation
  readonly width: number
  readonly height: number
  readonly crop: CropPlan | undefined
  readonly cropShape: CropShape
  readonly angle: number
  readonly flipHorizontal: boolean
  readonly flipVertical: boolean
  readonly borderWidth: number
  readonly borderColor: string
  readonly radius: number
}

const finite = (value: number, fallback: number): number =>
  Number.isFinite(value) ? value : fallback

const percent = (value: number): number => clamp(finite(value, 50), 0, 100) / 100

/** Parse the exact `width:height` ratio a crop page accepts. */
export const parseCropRatio = (value: string): CropRatio => {
  const parts = value.trim().split(":")
  if (parts.length !== 2) imageInputError("Enter a crop ratio like 1:1 or 16:9.")
  const width = Number((parts[0] ?? "").trim())
  const height = Number((parts[1] ?? "").trim())
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    imageInputError("The crop ratio needs two positive numbers, such as 1:1 or 16:9.")
  }
  return { width, height }
}

/**
 * The largest window with the requested ratio that fits the source, moved by
 * the two percentage offsets. A circle crop always uses a centred square.
 */
export const cropPlan = (
  sourceWidth: number,
  sourceHeight: number,
  ratioText: string,
  shape: CropShape,
  offsetX = 50,
  offsetY = 50,
): CropPlan => {
  if (
    !Number.isFinite(sourceWidth) ||
    !Number.isFinite(sourceHeight) ||
    sourceWidth < 1 ||
    sourceHeight < 1
  ) {
    imageInputError("The crop needs an image with at least one visible pixel.")
  }
  const parsed = parseCropRatio(ratioText)
  const ratio = shape === "circle" ? 1 : parsed.width / parsed.height
  const imageRatio = sourceWidth / sourceHeight
  const width =
    imageRatio >= ratio
      ? Math.min(sourceWidth, Math.max(1, Math.round(sourceHeight * ratio)))
      : sourceWidth
  const height =
    imageRatio >= ratio
      ? sourceHeight
      : Math.min(sourceHeight, Math.max(1, Math.round(sourceWidth / ratio)))
  const roomX = Math.max(0, sourceWidth - width)
  const roomY = Math.max(0, sourceHeight - height)
  return {
    x: clamp(Math.round(roomX * percent(offsetX)), 0, roomX),
    y: clamp(Math.round(roomY * percent(offsetY)), 0, roomY),
    width,
    height,
  }
}

/** The bounding box a rotated image needs, rounded to whole pixels. */
export const rotatedSize = (
  width: number,
  height: number,
  angle: number,
): { readonly width: number; readonly height: number } => {
  const radians = (finite(angle, 0) * Math.PI) / 180
  const cos = Math.abs(Math.cos(radians))
  const sin = Math.abs(Math.sin(radians))
  return {
    width: Math.max(1, Math.round(width * cos + height * sin)),
    height: Math.max(1, Math.round(width * sin + height * cos)),
  }
}

/** Wrap any clockwise angle into 0–359 for labels and suffixes. */
export const normalizedAngle = (angle: number): number => {
  const wrapped = ((finite(angle, 0) % 360) + 360) % 360
  return Math.round(wrapped) % 360
}

export const flipFlags = (
  flip: FlipDirection,
): { readonly horizontal: boolean; readonly vertical: boolean } => ({
  horizontal: flip === "h" || flip === "both",
  vertical: flip === "v" || flip === "both",
})

export const frameWidth = (borderWidth: number): number =>
  clamp(Math.round(finite(borderWidth, 0)), 0, 200)

export const frameSize = (
  width: number,
  height: number,
  borderWidth: number,
): { readonly width: number; readonly height: number } => {
  const border = frameWidth(borderWidth)
  return { width: width + border * 2, height: height + border * 2 }
}

/** Clamp a corner radius to half the shorter side so it never overflows. */
export const roundedRadius = (radius: number, width: number, height: number): number =>
  clamp(Math.round(finite(radius, 0)), 0, Math.max(0, Math.min(width, height) / 2))

export const planTransform = (
  sourceWidth: number,
  sourceHeight: number,
  values: TransformValues,
): TransformPlan => {
  if (values.operation === "crop") {
    const crop = cropPlan(
      sourceWidth,
      sourceHeight,
      values.ratio,
      values.cropShape,
      values.cropX,
      values.cropY,
    )
    return {
      operation: "crop",
      width: crop.width,
      height: crop.height,
      crop,
      cropShape: values.cropShape,
      angle: 0,
      flipHorizontal: false,
      flipVertical: false,
      borderWidth: 0,
      borderColor: "#F4F0E8",
      radius: 0,
    }
  }
  if (values.operation === "rotate") {
    if (!Number.isFinite(values.angle)) imageInputError("Enter a rotation angle in degrees.")
    const size = rotatedSize(sourceWidth, sourceHeight, values.angle)
    const flags = flipFlags(values.flip)
    return {
      operation: "rotate",
      width: size.width,
      height: size.height,
      crop: undefined,
      cropShape: "rectangle",
      angle: values.angle,
      flipHorizontal: flags.horizontal,
      flipVertical: flags.vertical,
      borderWidth: 0,
      borderColor: "#F4F0E8",
      radius: 0,
    }
  }
  if (values.operation === "frame") {
    const borderWidth = frameWidth(values.borderWidth)
    const size = frameSize(sourceWidth, sourceHeight, borderWidth)
    return {
      operation: "frame",
      width: size.width,
      height: size.height,
      crop: undefined,
      cropShape: "rectangle",
      angle: 0,
      flipHorizontal: false,
      flipVertical: false,
      borderWidth,
      borderColor: normalizeHexColor(values.borderColor, "#F4F0E8"),
      radius: 0,
    }
  }
  return {
    operation: "round",
    width: sourceWidth,
    height: sourceHeight,
    crop: undefined,
    cropShape: "rectangle",
    angle: 0,
    flipHorizontal: false,
    flipVertical: false,
    borderWidth: 0,
    borderColor: "#F4F0E8",
    radius: roundedRadius(values.radius, sourceWidth, sourceHeight),
  }
}

/**
 * Draw one planned transform onto an empty canvas. Crop, rotate and round
 * never paint a background; only the frame operation paints its border.
 */
export const drawTransform = (
  context: CanvasRenderingContext2D,
  source: CanvasImageSource,
  plan: TransformPlan,
  sourceWidth: number,
  sourceHeight: number,
): void => {
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  if (plan.operation === "crop") {
    const crop = plan.crop
    if (crop === undefined) return
    if (plan.cropShape === "circle") {
      context.save()
      context.beginPath()
      context.arc(
        plan.width / 2,
        plan.height / 2,
        Math.min(plan.width, plan.height) / 2,
        0,
        Math.PI * 2,
      )
      context.clip()
    }
    context.drawImage(
      source,
      crop.x,
      crop.y,
      crop.width,
      crop.height,
      0,
      0,
      plan.width,
      plan.height,
    )
    if (plan.cropShape === "circle") context.restore()
    return
  }
  if (plan.operation === "rotate") {
    context.save()
    context.translate(plan.width / 2, plan.height / 2)
    context.rotate((plan.angle * Math.PI) / 180)
    context.scale(plan.flipHorizontal ? -1 : 1, plan.flipVertical ? -1 : 1)
    context.drawImage(source, -sourceWidth / 2, -sourceHeight / 2, sourceWidth, sourceHeight)
    context.restore()
    return
  }
  if (plan.operation === "frame") {
    if (plan.borderWidth > 0) {
      context.fillStyle = plan.borderColor
      context.fillRect(0, 0, plan.width, plan.height)
    }
    context.drawImage(source, plan.borderWidth, plan.borderWidth, sourceWidth, sourceHeight)
    return
  }
  if (plan.radius > 0) {
    context.save()
    roundedRect(context, 0, 0, plan.width, plan.height, plan.radius)
    context.clip()
    context.drawImage(source, 0, 0, plan.width, plan.height)
    context.restore()
    return
  }
  context.drawImage(source, 0, 0, plan.width, plan.height)
}

const ratioToken = (value: string): string =>
  value
    .trim()
    .replace(/\s+/gu, "")
    .replace(/[:/]/gu, "x")
    .replace(/[^0-9a-z.-]+/giu, "") || "ratio"

/** A stable suffix that names the exact operation and its settings. */
export const transformSuffix = (values: TransformValues): string => {
  if (values.operation === "crop") {
    return values.cropShape === "circle" ? "-circle" : `-crop-${ratioToken(values.ratio)}`
  }
  if (values.operation === "rotate") {
    const angle = normalizedAngle(values.angle)
    const flags = flipFlags(values.flip)
    const parts: Array<string> = []
    if (angle !== 0) parts.push(`-rot${angle}`)
    if (flags.horizontal) parts.push("-flipx")
    if (flags.vertical) parts.push("-flipy")
    return parts.length > 0 ? parts.join("") : "-rot0"
  }
  if (values.operation === "frame") {
    return `-frame-${frameWidth(values.borderWidth)}`
  }
  return `-round-${Math.round(clamp(finite(values.radius, 0), 0, 500))}`
}

/** Preserve the source stem and always produce a safe PNG entry name. */
export const transformEntryName = (fileName: string, suffix: string): string => {
  const stem = sanitizeFileName(fileStem(fileName), "image")
  return sanitizeFileName(`${stem}${suffix}.png`, `image${suffix}.png`)
}

export const operationLabel = (operation: TransformOperation): string => {
  if (operation === "crop") return "Crop"
  if (operation === "rotate") return "Rotate"
  if (operation === "frame") return "Frame"
  return "Rounded corners"
}
