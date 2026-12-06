import { B, type Result } from "@liteutils/toolkit"

/**
 * Canvas, decoding and colour helpers shared by the image jobs.
 *
 * The frozen `packages/tools-catalog/src/impl/image.ts` primitives are copied
 * here so every port imports the same rules: a 12,000 px / 48 megapixel canvas
 * guard, the same `<img>` fallback for SVG, and the same MIME and extension
 * tables. The module has no top-level DOM access, so a worker job can import
 * the pure parts; `decodeImage` and the drawing helpers only touch the DOM
 * when a main-thread job calls them.
 */

export type ExportFormat = "png" | "jpeg" | "webp" | "avif"

export interface DecodedImage {
  readonly source: CanvasImageSource
  readonly width: number
  readonly height: number
  readonly close: () => void
}

export interface EncodedImage {
  readonly blob: Blob
  readonly mime: string
  readonly extension: string
}

export interface ImageRgb {
  readonly r: number
  readonly g: number
  readonly b: number
}

export const MAX_CANVAS_SIDE = 12_000
export const MAX_CANVAS_PIXELS = 48_000_000

export const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "avif", "gif", "svg", "bmp"])

export const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
  bmp: "image/bmp",
}

export const MIME_BY_FORMAT: Readonly<Record<ExportFormat, string>> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
}

export const EXTENSION_BY_FORMAT: Readonly<Record<ExportFormat, string>> = {
  png: "png",
  jpeg: "jpg",
  webp: "webp",
  avif: "avif",
}

/** An expected input problem; jobs turn it into a notice block. */
export class ImageInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ImageInputError"
  }
}

export const imageInputError = (message: string): never => {
  throw new ImageInputError(message)
}

export const abortIfNeeded = (signal: AbortSignal): void => {
  if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
}

/**
 * Expected bad input becomes a notice block (Definition of Done §5), while an
 * abort still cancels the job and an unexpected error still fails it.
 */
export const catchImageInput = async (
  signal: AbortSignal,
  title: string,
  work: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await work()
  } catch (cause) {
    if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
    if (cause instanceof ImageInputError) {
      return { blocks: [B.notice("error", title, cause.message)] }
    }
    throw cause
  }
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const round = (value: number, digits = 1): number => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${round(bytes / 1024)} KB`
  return `${round(bytes / (1024 * 1024))} MB`
}

const baseName = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

/** The file name without its final extension, for batch output names. */
export const fileStem = baseName

export const withSuffix = (name: string, suffix: string, extension: string): string =>
  `${baseName(name)}${suffix}.${extension}`

export const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index + 1).toLowerCase()
}

export const effectiveMime = (file: File): string => {
  const declared = file.type.toLowerCase()
  if (declared === "image/jpg") return "image/jpeg"
  if (declared.startsWith("image/")) return declared
  return MIME_BY_EXTENSION[extensionOf(file.name)] ?? ""
}

export const isImageFile = (file: File): boolean =>
  file.type.startsWith("image/") || IMAGE_EXTENSIONS.has(extensionOf(file.name))

export const requireImageFile = (
  file: File,
  message = `${file.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, AVIF, GIF, or SVG.`,
): File => {
  if (!isImageFile(file)) imageInputError(message)
  return file
}

export const exportFormat = (value: string, fallback: ExportFormat): ExportFormat => {
  const normal = value.toLowerCase()
  if (normal === "jpg" || normal === "jpeg") return "jpeg"
  if (normal === "png" || normal === "webp" || normal === "avif") return normal
  return fallback
}

export const formatForFile = (file: File): ExportFormat => {
  const mime = effectiveMime(file)
  if (mime === "image/jpeg") return "jpeg"
  if (mime === "image/webp") return "webp"
  if (mime === "image/png") return "png"
  return "png"
}

export const parseHexColor = (value: string): ImageRgb | undefined => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return undefined
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

export const normalizeHexColor = (value: string, fallback: string): string => {
  const color = parseHexColor(value)
  if (color === undefined) return fallback
  return `#${[color.r, color.g, color.b]
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

export const relativeLuminance = (color: ImageRgb): number => {
  const linear = (channel: number): number => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b)
}

export const inkFor = (background: string): string => {
  const color = parseHexColor(background) ?? { r: 244, g: 240, b: 232 }
  return relativeLuminance(color) > 0.45 ? "#211D17" : "#F4F0E8"
}

export const percentLabel = (value: number): string => `${Math.round(value * 10) / 10}%`

export const colorDistance = (data: Uint8ClampedArray, offset: number, color: ImageRgb): number => {
  const dr = (data[offset] ?? 0) - color.r
  const dg = (data[offset + 1] ?? 0) - color.g
  const db = (data[offset + 2] ?? 0) - color.b
  return Math.sqrt((dr * dr + dg * dg + db * db) / 3)
}

export const nearestSeedDistance = (
  data: Uint8ClampedArray,
  offset: number,
  seeds: ReadonlyArray<ImageRgb>,
): number => {
  let nearest = Number.POSITIVE_INFINITY
  for (const seed of seeds) {
    const distance = colorDistance(data, offset, seed)
    if (distance < nearest) nearest = distance
  }
  return nearest
}

export const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

export const context2d = (
  canvas: HTMLCanvasElement,
  readFrequently = false,
): CanvasRenderingContext2D => {
  const context = canvas.getContext("2d", readFrequently ? { willReadFrequently: true } : undefined)
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")
  return context
}

export const guardCanvas = (width: number, height: number): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    imageInputError("The output size must be at least 1 × 1 pixel.")
  }
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE || width * height > MAX_CANVAS_PIXELS) {
    imageInputError(
      `That would be ${Math.round(width)} × ${Math.round(height)} pixels. This browser canvas stays comfortable below ${MAX_CANVAS_SIDE.toLocaleString()} px per side; pick a smaller size.`,
    )
  }
}

export const canvasBlob = (
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) {
          reject(
            new Error(
              "The browser could not encode this image. Try a smaller size or a different format.",
            ),
          )
          return
        }
        resolve(blob)
      },
      mime,
      quality,
    )
  })

export const encodeCanvas = async (
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality = 0.9,
): Promise<EncodedImage> => {
  const mime = MIME_BY_FORMAT[format]
  const blob = await canvasBlob(canvas, mime, format === "png" ? undefined : clamp(quality, 0, 1))
  if (blob.type !== mime) {
    throw new Error(
      `This browser cannot encode ${format.toUpperCase()}. Choose PNG, JPEG, or WebP instead.`,
    )
  }
  return { blob, mime, extension: EXTENSION_BY_FORMAT[format] }
}

const decodeWithElement = (file: File): Promise<DecodedImage> => {
  const url = URL.createObjectURL(file)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = "async"
    image.onload = () => {
      const width = image.naturalWidth || image.width
      const height = image.naturalHeight || image.height
      if (width < 1 || height < 1) {
        URL.revokeObjectURL(url)
        reject(
          new ImageInputError(
            `${file.name} has no visible pixels. Try exporting it as a PNG or JPEG.`,
          ),
        )
        return
      }
      resolve({
        source: image,
        width,
        height,
        close: () => URL.revokeObjectURL(url),
      })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(
        new ImageInputError(
          `Could not read ${file.name} as an image. Try a PNG, JPEG, WebP, or AVIF exported from another app.`,
        ),
      )
    }
    image.src = url
  })
}

export const decodeImage = async (file: File): Promise<DecodedImage> => {
  if (!effectiveMime(file).startsWith("image/")) {
    imageInputError(
      `${file.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, AVIF, GIF, or SVG.`,
    )
  }
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file)
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close(),
        }
      }
      bitmap.close()
    } catch {
      // SVG and a few older containers decode through an <img> instead.
    }
  }
  return decodeWithElement(file)
}

export const canvasFromImage = (
  image: DecodedImage,
  width: number,
  height: number,
  background?: string,
): HTMLCanvasElement => {
  guardCanvas(width, height)
  const canvas = createCanvas(width, height)
  const context = context2d(canvas)
  if (background !== undefined) {
    context.fillStyle = background
    context.fillRect(0, 0, width, height)
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(image.source, 0, 0, width, height)
  return canvas
}

export const roundedRect = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void => {
  const r = clamp(radius, 0, Math.min(width, height) / 2)
  context.beginPath()
  if (r < 0.5) {
    context.rect(x, y, width, height)
    return
  }
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

export const drawContained = (
  context: CanvasRenderingContext2D,
  image: DecodedImage,
  width: number,
  height: number,
): void => {
  const padding = Math.max(1, Math.round(Math.min(width, height) * 0.08))
  const availableWidth = Math.max(1, width - padding * 2)
  const availableHeight = Math.max(1, height - padding * 2)
  const scale = Math.min(availableWidth / image.width, availableHeight / image.height)
  const drawWidth = Math.max(1, Math.round(image.width * scale))
  const drawHeight = Math.max(1, Math.round(image.height * scale))
  const x = Math.round((width - drawWidth) / 2)
  const y = Math.round((height - drawHeight) / 2)
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(image.source, x, y, drawWidth, drawHeight)
}

export const drawLetterIcon = (
  context: CanvasRenderingContext2D,
  size: number,
  letter: string,
  background: string,
  shape: string,
): void => {
  context.save()
  if (shape === "circle") {
    context.beginPath()
    context.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2)
    context.clip()
  } else if (shape === "rounded") {
    roundedRect(context, 0, 0, size, size, Math.round(size * 0.18))
    context.clip()
  }
  context.fillStyle = background
  context.fillRect(0, 0, size, size)
  const glyph = Array.from(letter)[0] ?? "L"
  context.fillStyle = inkFor(background)
  context.font = `700 ${Math.round(size * 0.58)}px "Public Sans", system-ui, sans-serif`
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.fillText(glyph.toUpperCase(), size / 2, size / 2 + size * 0.02)
  context.restore()
}

/** The frozen ICO container: 16-byte directory entries, PNG payloads. */
export const buildIco = (
  sizes: ReadonlyArray<number>,
  images: ReadonlyArray<Uint8Array>,
): Uint8Array => {
  const headerSize = 6
  const directorySize = 16 * images.length
  const totalSize =
    headerSize + directorySize + images.reduce((sum, image) => sum + image.byteLength, 0)
  const bytes = new Uint8Array(totalSize)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, 0, true)
  view.setUint16(2, 1, true)
  view.setUint16(4, images.length, true)
  let offset = headerSize + directorySize
  images.forEach((image, index) => {
    const entry = headerSize + index * 16
    const size = sizes[index] ?? 0
    view.setUint8(entry, size >= 256 ? 0 : size)
    view.setUint8(entry + 1, size >= 256 ? 0 : size)
    view.setUint8(entry + 2, 0)
    view.setUint8(entry + 3, 0)
    view.setUint16(entry + 4, 1, true)
    view.setUint16(entry + 6, 32, true)
    view.setUint32(entry + 8, image.byteLength, true)
    view.setUint32(entry + 12, offset, true)
    bytes.set(image, offset)
    offset += image.byteLength
  })
  return bytes
}

/** The main-thread inspect fact every image job shows on a file card. */
export const inspectImageDimensions = async (
  file: File,
): Promise<ReadonlyArray<{ readonly label: string; readonly value: string }>> => {
  try {
    const decoded = await decodeImage(file)
    try {
      return [{ label: "Size", value: `${decoded.width} × ${decoded.height}` }]
    } finally {
      decoded.close()
    }
  } catch {
    return [{ label: "Size", value: "unreadable" }]
  }
}
