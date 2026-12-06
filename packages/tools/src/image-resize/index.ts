import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type ResizeValues = ValuesOf<typeof meta.fields>
type ExportFormat = "png" | "jpeg" | "webp" | "avif"

interface DecodedImage {
  readonly source: CanvasImageSource
  readonly width: number
  readonly height: number
  readonly close: () => void
}

interface EncodedImage {
  readonly blob: Blob
  readonly mime: string
  readonly extension: string
}

const MAX_CANVAS_SIDE = 12_000
const MAX_CANVAS_PIXELS = 48_000_000

const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "avif", "gif", "svg", "bmp"])

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  svg: "image/svg+xml",
  bmp: "image/bmp",
}

const MIME_BY_FORMAT: Readonly<Record<ExportFormat, string>> = {
  png: "image/png",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
}

const EXTENSION_BY_FORMAT: Readonly<Record<ExportFormat, string>> = {
  png: "png",
  jpeg: "jpg",
  webp: "webp",
  avif: "avif",
}

const baseName = (name: string): string => {
  const slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"))
  return slash === -1 ? name : name.slice(slash + 1)
}

const pathStem = (name: string): string => {
  const base = baseName(name)
  const dot = base.lastIndexOf(".")
  return dot <= 0 ? base : base.slice(0, dot)
}

const extensionOf = (name: string): string => {
  const base = baseName(name)
  const dot = base.lastIndexOf(".")
  return dot === -1 ? "" : base.slice(dot + 1).toLowerCase()
}

const withSuffix = (name: string, suffix: string, extension: string): string =>
  `${pathStem(name)}${suffix}.${extension}`

const effectiveMime = (file: File): string => {
  const declared = file.type.toLowerCase()
  if (declared === "image/jpg") return "image/jpeg"
  if (declared.startsWith("image/")) return declared
  return MIME_BY_EXTENSION[extensionOf(file.name)] ?? ""
}

const isImageFile = (file: File): boolean =>
  file.type.startsWith("image/") || IMAGE_EXTENSIONS.has(extensionOf(file.name))

const formatForFile = (file: File): ExportFormat => {
  const mime = effectiveMime(file)
  if (mime === "image/jpeg") return "jpeg"
  if (mime === "image/webp") return "webp"
  if (mime === "image/png") return "png"
  return "png"
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${Math.round((bytes / 1024) * 10) / 10} KB`
  return `${Math.round((bytes / (1024 * 1024)) * 10) / 10} MB`
}

const abortIfNeeded = (signal: AbortSignal): void => {
  if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
}

const guardCanvas = (width: number, height: number): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    throw new Error("The output size must be at least 1 × 1 pixel.")
  }
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE || width * height > MAX_CANVAS_PIXELS) {
    throw new Error(
      `That would be ${Math.round(width)} × ${Math.round(height)} pixels. This browser canvas stays comfortable below ${MAX_CANVAS_SIDE.toLocaleString()} px per side; pick a smaller size.`,
    )
  }
}

/**
 * The number the old page showed before drawing: pixels mode uses width when
 * the ratio is locked, percentage mode scales both sides.
 */
export const resizedDimensions = (
  width: number,
  height: number,
  values: Pick<ResizeValues, "mode" | "width" | "height" | "percent" | "lockAspect">,
): { readonly width: number; readonly height: number } => {
  const percentMode = values.mode === "percent"
  const nextWidth = Math.round(percentMode ? width * (values.percent / 100) : values.width)
  const nextHeight = values.lockAspect
    ? Math.round((nextWidth * height) / width)
    : Math.round(percentMode ? height * (values.percent / 100) : values.height)
  guardCanvas(nextWidth, nextHeight)
  return { width: nextWidth, height: nextHeight }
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
        reject(new Error(`${file.name} has no visible pixels. Try exporting it as a PNG or JPEG.`))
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
        new Error(
          `Could not read ${file.name} as an image. Try a PNG, JPEG, WebP, or AVIF exported from another app.`,
        ),
      )
    }
    image.src = url
  })
}

const decodeImage = async (file: File): Promise<DecodedImage> => {
  if (!effectiveMime(file).startsWith("image/") && !isImageFile(file)) {
    throw new Error(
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

const encodeCanvas = async (
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality = 0.92,
): Promise<EncodedImage> => {
  const mime = MIME_BY_FORMAT[format]
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (encoded) => {
        if (encoded === null) {
          reject(
            new Error(
              "The browser could not encode this image. Try a smaller size or a different format.",
            ),
          )
          return
        }
        resolve(encoded)
      },
      mime,
      format === "png" ? undefined : Math.max(0, Math.min(1, quality)),
    )
  })
  if (blob.type !== mime) {
    throw new Error(
      `This browser cannot encode ${format.toUpperCase()}. Choose PNG, JPEG, or WebP instead.`,
    )
  }
  return { blob, mime, extension: EXTENSION_BY_FORMAT[format] }
}

const resizeFile = async (
  file: File,
  values: ResizeValues,
  signal: AbortSignal,
): Promise<{ readonly file: File; readonly text: string }> => {
  abortIfNeeded(signal)
  const decoded = await decodeImage(file)
  try {
    const size = resizedDimensions(decoded.width, decoded.height, values)
    abortIfNeeded(signal)
    const canvas = document.createElement("canvas")
    canvas.width = size.width
    canvas.height = size.height
    const context = canvas.getContext("2d")
    if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")
    context.imageSmoothingEnabled = true
    context.imageSmoothingQuality = "high"
    context.drawImage(decoded.source, 0, 0, size.width, size.height)
    abortIfNeeded(signal)
    const encoded = await encodeCanvas(canvas, formatForFile(file))
    const name = withSuffix(file.name, `-${size.width}x${size.height}`, encoded.extension)
    return {
      file: new File([encoded.blob], name, { type: encoded.mime }),
      text: `Resized ${file.name} from ${decoded.width}×${decoded.height} to ${size.width}×${size.height} (${formatBytes(encoded.blob.size)}).`,
    }
  } finally {
    decoded.close()
  }
}

/**
 * The first real job port. It runs on the main thread because SVG input is
 * decoded through an <img> element, which workers do not have; raster work is
 * still bounded by the same canvas guard as the frozen page.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: async (file) => {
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
  },
  run: async (input, ctx): Promise<Result> => {
    if (input.files.length === 0) throw new Error("Choose at least one image to resize.")
    const blocks: Array<ReturnType<typeof B.file>> = []
    const lines: Array<string> = []
    for (const [index, file] of input.files.entries()) {
      abortIfNeeded(ctx.signal)
      ctx.progress(5 + Math.round((index / input.files.length) * 85), `Resizing ${file.name}`)
      const resized = await resizeFile(file, input.values, ctx.signal)
      blocks.push(B.file(resized.file.name, resized.file.type, resized.file))
      lines.push(resized.text)
    }
    ctx.progress(95, "Writing files")
    abortIfNeeded(ctx.signal)
    ctx.progress(100, "Done")
    return {
      blocks,
      ...(lines.length > 0 ? { primaryText: lines.join("\n") } : {}),
    }
  },
})
