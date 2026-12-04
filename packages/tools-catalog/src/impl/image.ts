import type { ToolRunInput } from "@liteutils/domain"
import type { ToolModule } from "../index.ts"
import {
  clamp,
  defineTool,
  fail,
  formatBytes,
  makeFile,
  optionBoolean,
  optionNumber,
  optionString,
  requireFile,
  sha256Hex,
  withSuffix,
} from "./core.ts"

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

interface Rgb {
  readonly r: number
  readonly g: number
  readonly b: number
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

const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index + 1).toLowerCase()
}

const effectiveMime = (file: File): string => {
  const declared = file.type.toLowerCase()
  if (declared === "image/jpg") return "image/jpeg"
  if (declared.startsWith("image/")) return declared
  return MIME_BY_EXTENSION[extensionOf(file.name)] ?? ""
}

const isImageFile = (file: File): boolean =>
  file.type.startsWith("image/") || IMAGE_EXTENSIONS.has(extensionOf(file.name))

const requireImage = (input: ToolRunInput, message: string): File => {
  const file = requireFile(input, message)
  if (!isImageFile(file)) {
    fail(
      `${file.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, AVIF, GIF, or SVG.`,
    )
  }
  return file
}

const exportFormat = (value: string, fallback: ExportFormat): ExportFormat => {
  const normal = value.toLowerCase()
  if (normal === "jpg" || normal === "jpeg") return "jpeg"
  if (normal === "png" || normal === "webp" || normal === "avif") return normal
  return fallback
}

const formatForFile = (file: File): ExportFormat => {
  const mime = effectiveMime(file)
  if (mime === "image/jpeg") return "jpeg"
  if (mime === "image/webp") return "webp"
  if (mime === "image/png") return "png"
  return "png"
}

const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

const context2d = (canvas: HTMLCanvasElement, readFrequently = false): CanvasRenderingContext2D => {
  const context = canvas.getContext("2d", readFrequently ? { willReadFrequently: true } : undefined)
  if (context === null) return fail("Canvas 2D is unavailable in this browser.")
  return context
}

const guardCanvas = (width: number, height: number): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    fail("The output size must be at least 1 × 1 pixel.")
  }
  if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE || width * height > MAX_CANVAS_PIXELS) {
    fail(
      `That would be ${Math.round(width)} × ${Math.round(height)} pixels. This browser canvas stays comfortable below ${MAX_CANVAS_SIDE.toLocaleString()} px per side; pick a smaller size.`,
    )
  }
}

const canvasBlob = (canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> =>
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

const encodeCanvas = async (
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality = 0.9,
): Promise<EncodedImage> => {
  const mime = MIME_BY_FORMAT[format]
  const blob = await canvasBlob(canvas, mime, format === "png" ? undefined : clamp(quality, 0, 1))
  if (blob.type !== mime) {
    fail(`This browser cannot encode ${format.toUpperCase()}. Choose PNG, JPEG, or WebP instead.`)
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
  const mime = effectiveMime(file)
  if (!mime.startsWith("image/")) {
    fail(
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

const canvasFromImage = (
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

const encodedFile = (name: string, encoded: EncodedImage): File =>
  makeFile(name, encoded.mime, [encoded.blob])

const roundedRect = (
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

const parseHex = (value: string): Rgb | undefined => {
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

const normalizeColor = (value: string, fallback: string): string => {
  const color = parseHex(value)
  if (color === undefined) return fallback
  return `#${[color.r, color.g, color.b]
    .map((channel) => channel.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`
}

const relativeLuminance = (color: Rgb): number => {
  const linear = (channel: number): number => {
    const value = channel / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b)
}

const inkFor = (background: string): string => {
  const color = parseHex(background) ?? { r: 244, g: 240, b: 232 }
  return relativeLuminance(color) > 0.45 ? "#211D17" : "#F4F0E8"
}

const base64Of = (bytes: Uint8Array): string => {
  let binary = ""
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize))
  }
  return btoa(binary)
}

const percentLabel = (value: number): string => `${Math.round(value * 10) / 10}%`

const colorDistance = (data: Uint8ClampedArray, offset: number, color: Rgb): number => {
  const dr = (data[offset] ?? 0) - color.r
  const dg = (data[offset + 1] ?? 0) - color.g
  const db = (data[offset + 2] ?? 0) - color.b
  return Math.sqrt((dr * dr + dg * dg + db * db) / 3)
}

const nearestSeedDistance = (
  data: Uint8ClampedArray,
  offset: number,
  seeds: ReadonlyArray<Rgb>,
): number => {
  let nearest = Number.POSITIVE_INFINITY
  for (const seed of seeds) {
    const distance = colorDistance(data, offset, seed)
    if (distance < nearest) nearest = distance
  }
  return nearest
}

const imageResize = defineTool(
  "image-resize",
  async (input) => {
    const file = requireImage(input, "Choose an image to resize.")
    const decoded = await decodeImage(file)
    try {
      const mode = optionString(input, "mode", "pixels")
      const lockAspect = optionBoolean(input, "lockAspect", true)
      const requestedWidth = optionNumber(input, "width", decoded.width)
      const requestedHeight = optionNumber(input, "height", decoded.height)
      const percent = clamp(optionNumber(input, "percent", 50), 1, 400) / 100
      const percentMode = mode === "percent"
      const width = Math.round(percentMode ? decoded.width * percent : requestedWidth)
      const height = lockAspect
        ? Math.round((width * decoded.height) / decoded.width)
        : Math.round(percentMode ? decoded.height * percent : requestedHeight)
      const canvas = canvasFromImage(decoded, width, height)
      const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
      const name = withSuffix(file.name, `-${width}x${height}`, encoded.extension)
      return {
        files: [encodedFile(name, encoded)],
        text: `Resized ${file.name} from ${decoded.width}×${decoded.height} to ${width}×${height} (${formatBytes(encoded.blob.size)}).`,
      }
    } finally {
      decoded.close()
    }
  },
  "Resized",
)

const imageConvert = defineTool(
  "image-convert",
  async (input) => {
    const file = requireImage(input, "Choose an image to convert.")
    const format = exportFormat(optionString(input, "format", "webp"), "png")
    const quality = clamp(optionNumber(input, "quality", 90), 1, 100) / 100
    const decoded = await decodeImage(file)
    try {
      const canvas = canvasFromImage(
        decoded,
        decoded.width,
        decoded.height,
        format === "jpeg" ? "#FFFFFF" : undefined,
      )
      const encoded = await encodeCanvas(canvas, format, quality)
      const name = withSuffix(file.name, "", encoded.extension)
      return {
        files: [encodedFile(name, encoded)],
        text: `Converted ${file.name} (${formatBytes(file.size)}) to ${encoded.extension.toUpperCase()} (${formatBytes(encoded.blob.size)}).`,
      }
    } finally {
      decoded.close()
    }
  },
  "Converted",
)

const imageCompress = defineTool(
  "image-compress",
  async (input) => {
    const file = requireImage(input, "Choose an image to compress.")
    const format = exportFormat(optionString(input, "format", "webp"), "webp")
    const quality = clamp(optionNumber(input, "quality", 75), 1, 100) / 100
    const decoded = await decodeImage(file)
    try {
      const canvas = canvasFromImage(
        decoded,
        decoded.width,
        decoded.height,
        format === "jpeg" ? "#FFFFFF" : undefined,
      )
      const encoded = await encodeCanvas(canvas, format, quality)
      const name = withSuffix(file.name, "-compressed", encoded.extension)
      const change = file.size > 0 ? (1 - encoded.blob.size / file.size) * 100 : 0
      const changeLabel =
        change >= 0.05
          ? `${Math.round(change)}% smaller`
          : change <= -0.05
            ? `${Math.round(Math.abs(change))}% larger`
            : "about the same size"
      const detail =
        format === "png"
          ? "PNG keeps every pixel lossless, so the quality slider is ignored"
          : `${encoded.extension.toUpperCase()} at ${Math.round(quality * 100)}% quality`
      return {
        files: [encodedFile(name, encoded)],
        text: `${formatBytes(file.size)} → ${formatBytes(encoded.blob.size)} (${changeLabel}) · ${detail}.`,
      }
    } finally {
      decoded.close()
    }
  },
  "Squeezed",
)

const imageCrop = defineTool(
  "image-crop",
  async (input) => {
    const file = requireImage(input, "Choose an image to crop.")
    const ratioText = optionString(input, "ratio", "1:1")
    const parts = ratioText.split(":").map((part) => Number.parseFloat(part.trim()))
    const ratioWidth = parts[0] ?? 1
    const ratioHeight = parts[1] ?? 1
    if (
      !Number.isFinite(ratioWidth) ||
      !Number.isFinite(ratioHeight) ||
      ratioWidth <= 0 ||
      ratioHeight <= 0
    ) {
      fail("Choose a valid crop ratio.")
    }
    const ratio = ratioWidth / ratioHeight
    const offsetX = clamp(optionNumber(input, "offsetX", 50), 0, 100) / 100
    const offsetY = clamp(optionNumber(input, "offsetY", 50), 0, 100) / 100
    const decoded = await decodeImage(file)
    try {
      const imageRatio = decoded.width / decoded.height
      const cropWidth =
        imageRatio >= ratio
          ? Math.min(decoded.width, Math.round(decoded.height * ratio))
          : decoded.width
      const cropHeight =
        imageRatio >= ratio
          ? decoded.height
          : Math.min(decoded.height, Math.round(decoded.width / ratio))
      const left = Math.min(
        decoded.width - cropWidth,
        Math.round((decoded.width - cropWidth) * offsetX),
      )
      const top = Math.min(
        decoded.height - cropHeight,
        Math.round((decoded.height - cropHeight) * offsetY),
      )
      const canvas = createCanvas(cropWidth, cropHeight)
      const context = context2d(canvas)
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = "high"
      context.drawImage(
        decoded.source,
        left,
        top,
        cropWidth,
        cropHeight,
        0,
        0,
        cropWidth,
        cropHeight,
      )
      const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
      const name = withSuffix(file.name, `-crop-${ratioText.replace(":", "x")}`, encoded.extension)
      return {
        files: [encodedFile(name, encoded)],
        text: `Cropped ${file.name} from ${decoded.width}×${decoded.height} to ${cropWidth}×${cropHeight} (${ratioText}) at ${Math.round(offsetX * 100)}% / ${Math.round(offsetY * 100)}% offset.`,
      }
    } finally {
      decoded.close()
    }
  },
  "Cropped",
)

const imageRotate = defineTool(
  "image-rotate",
  async (input) => {
    const file = requireImage(input, "Choose an image to rotate.")
    const angle = optionNumber(input, "angle", 90)
    const flipHorizontal = optionBoolean(input, "flipHorizontal", false)
    const flipVertical = optionBoolean(input, "flipVertical", false)
    if (!Number.isFinite(angle)) fail("Enter a rotation angle in degrees.")
    const decoded = await decodeImage(file)
    try {
      const radians = (angle * Math.PI) / 180
      const cos = Math.abs(Math.cos(radians))
      const sin = Math.abs(Math.sin(radians))
      const width = Math.max(1, Math.round(decoded.width * cos + decoded.height * sin))
      const height = Math.max(1, Math.round(decoded.width * sin + decoded.height * cos))
      guardCanvas(width, height)
      const canvas = createCanvas(width, height)
      const context = context2d(canvas)
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = "high"
      context.translate(width / 2, height / 2)
      context.rotate(radians)
      context.scale(flipHorizontal ? -1 : 1, flipVertical ? -1 : 1)
      context.drawImage(
        decoded.source,
        -decoded.width / 2,
        -decoded.height / 2,
        decoded.width,
        decoded.height,
      )
      const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
      const normalized = ((angle % 360) + 360) % 360
      const suffix = [
        `-rot${Math.round(normalized)}`,
        flipHorizontal ? "-flipx" : "",
        flipVertical ? "-flipy" : "",
      ].join("")
      const name = withSuffix(file.name, suffix, encoded.extension)
      const flips = [
        flipHorizontal ? "flipped horizontally" : "",
        flipVertical ? "flipped vertically" : "",
      ].filter((part) => part.length > 0)
      return {
        files: [encodedFile(name, encoded)],
        text: `Rotated ${file.name} ${Math.round(normalized)}° clockwise${flips.length > 0 ? ` and ${flips.join(" and ")}` : ""}. ${decoded.width}×${decoded.height} → ${width}×${height}.`,
      }
    } finally {
      decoded.close()
    }
  },
  "Rotated",
)

const imageWatermark = defineTool(
  "image-watermark",
  async (input) => {
    const file = requireImage(input, "Choose an image to watermark.")
    const text = optionString(input, "text", "").trim()
    if (text.length === 0) fail("Add watermark text first.")
    const opacity = clamp(optionNumber(input, "opacity", 40), 1, 100) / 100
    const corner = optionString(input, "corner", "bottom-right")
    const sizePercent = clamp(optionNumber(input, "size", 5), 1, 20) / 100
    const decoded = await decodeImage(file)
    try {
      const canvas = canvasFromImage(decoded, decoded.width, decoded.height)
      const context = context2d(canvas, true)
      const shortestSide = Math.min(decoded.width, decoded.height)
      let fontSize = Math.max(12, Math.round(shortestSide * sizePercent))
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
      const horizontal =
        corner === "bottom-left" || corner === "top-left"
          ? padding
          : corner === "center"
            ? Math.round((decoded.width - textWidth) / 2)
            : Math.round(decoded.width - padding - textWidth)
      const vertical =
        corner === "top-left" || corner === "top-right"
          ? padding
          : corner === "center"
            ? Math.round((decoded.height - textHeight) / 2)
            : Math.round(decoded.height - padding - textHeight)
      const sampleX = clamp(horizontal, 0, Math.max(0, decoded.width - 1))
      const sampleY = clamp(vertical, 0, Math.max(0, decoded.height - 1))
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
      const color = relativeLuminance(average) > 0.45 ? "#211D17" : "#F4F0E8"
      context.save()
      context.globalAlpha = opacity
      context.fillStyle = color
      context.textBaseline = "top"
      context.shadowColor =
        color === "#211D17" ? "rgba(244, 240, 232, 0.6)" : "rgba(33, 29, 23, 0.55)"
      context.shadowBlur = Math.max(2, fontSize * 0.12)
      context.fillText(text, horizontal, vertical)
      context.restore()
      context.textBaseline = "alphabetic"
      const encoded = await encodeCanvas(canvas, formatForFile(file), 0.92)
      const name = withSuffix(file.name, "-watermark", encoded.extension)
      return {
        files: [encodedFile(name, encoded)],
        text: `Stamped “${text}” on ${file.name} at ${corner.replace("-", " ")}, ${Math.round(opacity * 100)}% opacity.`,
      }
    } finally {
      decoded.close()
    }
  },
  "Stamped",
)

const imageToBase64 = defineTool(
  "image-to-base64",
  async (input) => {
    const file = requireImage(input, "Choose an image to encode.")
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (bytes.length === 0) fail(`${file.name} is empty.`)
    const mime = effectiveMime(file)
    const dataUri = `data:${mime};base64,${base64Of(bytes)}`
    const name = withSuffix(file.name, "-base64", "txt")
    return {
      text: dataUri,
      files: [makeFile(name, "text/plain", [dataUri])],
    }
  },
  "Encoded",
)

const imagePalette = defineTool(
  "image-palette",
  async (input) => {
    const file = requireImage(input, "Choose an image to pull a palette from.")
    const requested = Math.round(clamp(optionNumber(input, "colors", 6), 2, 6))
    const decoded = await decodeImage(file)
    try {
      const scale = Math.min(1, 200 / Math.max(decoded.width, decoded.height))
      const width = Math.max(1, Math.round(decoded.width * scale))
      const height = Math.max(1, Math.round(decoded.height * scale))
      const canvas = canvasFromImage(decoded, width, height)
      const data = context2d(canvas, true).getImageData(0, 0, width, height).data
      const buckets = new Map<number, { count: number; r: number; g: number; b: number }>()
      let total = 0
      for (let index = 0; index < data.length; index += 4) {
        const alpha = data[index + 3] ?? 0
        if (alpha < 128) continue
        const red = data[index] ?? 0
        const green = data[index + 1] ?? 0
        const blue = data[index + 2] ?? 0
        const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4)
        const bucket = buckets.get(key)
        if (bucket === undefined) {
          buckets.set(key, { count: 1, r: red, g: green, b: blue })
        } else {
          bucket.count += 1
          bucket.r += red
          bucket.g += green
          bucket.b += blue
        }
        total += 1
      }
      if (total === 0) fail("That image is fully transparent, so there is no palette to pull.")
      const candidates = [...buckets.values()]
        .map((bucket) => ({
          count: bucket.count,
          r: Math.round(bucket.r / bucket.count),
          g: Math.round(bucket.g / bucket.count),
          b: Math.round(bucket.b / bucket.count),
        }))
        .sort((left, right) => right.count - left.count)
      const selected: typeof candidates = []
      const thresholds = [60 ** 2, 42 ** 2, 28 ** 2, 16 ** 2, 0]
      for (const threshold of thresholds) {
        for (const candidate of candidates) {
          if (selected.length >= requested) break
          if (selected.some((color) => color === candidate)) continue
          const distinct = selected.every((color) => {
            const dr = color.r - candidate.r
            const dg = color.g - candidate.g
            const db = color.b - candidate.b
            return dr * dr + dg * dg + db * db >= threshold
          })
          if (distinct) selected.push(candidate)
        }
        if (selected.length >= requested) break
      }
      const swatches = selected.slice(0, requested).map((color, index) => {
        const hex = `#${[color.r, color.g, color.b]
          .map((channel) => channel.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase()}`
        return {
          hex,
          rgb: `rgb(${color.r}, ${color.g}, ${color.b})`,
          share: (color.count / total) * 100,
          variable: `--palette-${index + 1}`,
        }
      })
      return {
        text: [
          `Palette from ${file.name}`,
          `${swatches.length} colors sampled from ${width}×${height} preview pixels.`,
          "",
          ...swatches.map(
            (swatch, index) =>
              `${String(index + 1).padStart(2, " ")}  ${swatch.hex}  ${swatch.rgb}  ${percentLabel(swatch.share)}`,
          ),
          "",
          ":root {",
          ...swatches.map((swatch) => `  ${swatch.variable}: ${swatch.hex};`),
          "}",
        ].join("\n"),
      }
    } finally {
      decoded.close()
    }
  },
  "Pulled palette",
)

const drawContained = (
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

const drawLetterIcon = (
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

const buildIco = (sizes: ReadonlyArray<number>, images: ReadonlyArray<Uint8Array>): Uint8Array => {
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

const faviconGenerator = defineTool(
  "favicon-generator",
  async (input) => {
    const file = input.files[0]
    const letter = optionString(input, "letter", "L").trim() || "L"
    const background = normalizeColor(optionString(input, "background", "#E4572E"), "#E4572E")
    const shape = optionString(input, "shape", "rounded")
    let decoded: DecodedImage | undefined
    if (file !== undefined) {
      if (!isImageFile(file)) {
        fail(
          `${file.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, AVIF, GIF, or SVG.`,
        )
      }
      decoded = await decodeImage(file)
    }
    try {
      const sizes = [16, 32, 48, 192, 512]
      const pngs = new Map<number, Uint8Array>()
      for (const size of sizes) {
        const canvas = createCanvas(size, size)
        const context = context2d(canvas)
        if (decoded === undefined) {
          drawLetterIcon(context, size, letter, background, shape)
        } else {
          drawContained(context, decoded, size, size)
        }
        const blob = await canvasBlob(canvas, "image/png")
        pngs.set(size, new Uint8Array(await blob.arrayBuffer()))
      }
      const png = (size: number): Uint8Array => {
        const value = pngs.get(size)
        if (value === undefined) return fail(`Could not render the ${size}px icon.`)
        return value
      }
      const ico = buildIco([16, 32, 48], [png(16), png(32), png(48)])
      const { strToU8, zipSync } = await import("fflate")
      const manifest = JSON.stringify(
        {
          icons: [
            { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
            { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
          ],
        },
        null,
        2,
      )
      const entries: Record<string, Uint8Array> = {
        "favicon-16.png": png(16),
        "favicon-32.png": png(32),
        "favicon-48.png": png(48),
        "icon-192.png": png(192),
        "icon-512.png": png(512),
        "favicon.ico": ico,
        "site.webmanifest": strToU8(manifest),
      }
      const zip = zipSync(entries, { level: 6 })
      const zipName = withSuffix(
        file?.name ?? `letter-${Array.from(letter)[0] ?? "L"}`,
        "-icons",
        "zip",
      )
      return {
        files: [makeFile(zipName, "application/zip", [zip])],
        text:
          decoded === undefined
            ? `Generated favicon-16/32/48.png, icon-192/512.png, favicon.ico, and site.webmanifest from the letter ${Array.from(letter)[0] ?? "L"}.`
            : `Generated favicon-16/32/48.png, icon-192/512.png, favicon.ico, and site.webmanifest from ${file?.name ?? "the source image"}.`,
      }
    } finally {
      decoded?.close()
    }
  },
  "Generated icons",
)

const removeBackground = defineTool(
  "remove-background",
  async (input) => {
    const file = requireImage(input, "Choose an image with a plain background.")
    const tolerance = clamp(optionNumber(input, "tolerance", 24), 0, 100) / 100
    const decoded = await decodeImage(file)
    try {
      if (decoded.width * decoded.height > 24_000_000) {
        fail("That image is very large for background lift. Resize it below 24 megapixels first.")
      }
      const canvas = canvasFromImage(decoded, decoded.width, decoded.height)
      const context = context2d(canvas, true)
      const imageData = context.getImageData(0, 0, decoded.width, decoded.height)
      const data = imageData.data
      const width = decoded.width
      const height = decoded.height
      const pixelCount = width * height
      const seedAt = (x: number, y: number): Rgb => {
        const offset = (y * width + x) * 4
        return {
          r: data[offset] ?? 0,
          g: data[offset + 1] ?? 0,
          b: data[offset + 2] ?? 0,
        }
      }
      const seeds = [
        seedAt(0, 0),
        seedAt(width - 1, 0),
        seedAt(0, height - 1),
        seedAt(width - 1, height - 1),
      ]
      const threshold = tolerance * 200
      const state = new Uint8Array(pixelCount)
      const queue = new Int32Array(pixelCount)
      let head = 0
      let tail = 0
      let removed = 0
      const consider = (index: number): void => {
        if (state[index] !== 0) return
        if (nearestSeedDistance(data, index * 4, seeds) > threshold) {
          state[index] = 2
          return
        }
        state[index] = 1
        data[index * 4 + 3] = 0
        removed += 1
        queue[tail] = index
        tail += 1
      }
      consider(0)
      consider(width - 1)
      consider(pixelCount - width)
      consider(pixelCount - 1)
      while (head < tail) {
        const index = queue[head] ?? 0
        head += 1
        const x = index % width
        const y = (index / width) | 0
        if (x > 0) consider(index - 1)
        if (x < width - 1) consider(index + 1)
        if (y > 0) consider(index - width)
        if (y < height - 1) consider(index + width)
      }
      if (removed === 0) {
        fail(
          "No background pixels matched. Raise the tolerance or try an image with a plain, high-contrast background.",
        )
      }
      if (threshold > 0) {
        const span = Math.max(1, threshold * 0.75)
        for (let index = 0; index < pixelCount; index += 1) {
          if (state[index] === 1) continue
          const x = index % width
          const y = (index / width) | 0
          const touchesRemoved =
            (x > 0 && state[index - 1] === 1) ||
            (x < width - 1 && state[index + 1] === 1) ||
            (y > 0 && state[index - width] === 1) ||
            (y < height - 1 && state[index + width] === 1)
          if (!touchesRemoved) continue
          const distance = nearestSeedDistance(data, index * 4, seeds)
          if (distance > threshold + span) continue
          const alpha = Math.round(clamp((distance - threshold) / span, 0, 1) * 255)
          data[index * 4 + 3] = Math.min(data[index * 4 + 3] ?? 255, alpha)
        }
      }
      context.putImageData(imageData, 0, 0)
      const blob = await canvasBlob(canvas, "image/png")
      const name = withSuffix(file.name, "-transparent", "png")
      return {
        files: [makeFile(name, "image/png", [blob])],
        text: `Lifted ${percentLabel((removed / pixelCount) * 100)} of the pixels from the corners at ${Math.round(tolerance * 100)}% tolerance. Saved with a transparent background.`,
      }
    } finally {
      decoded.close()
    }
  },
  "Lifted background",
)

const screenshotStudio = defineTool(
  "screenshot-studio",
  async (input) => {
    const file = requireImage(input, "Choose a screenshot to frame.")
    const padding = Math.round(clamp(optionNumber(input, "padding", 24), 0, 160))
    const background = normalizeColor(optionString(input, "background", "#F4F0E8"), "#F4F0E8")
    const caption = optionString(input, "caption", "").trim()
    const shadow = optionBoolean(input, "shadow", true)
    const radius = Math.round(clamp(optionNumber(input, "radius", 12), 0, 64))
    const decoded = await decodeImage(file)
    try {
      let fontSize = Math.max(14, Math.min(28, Math.round(decoded.width * 0.04)))
      const captionHeight = caption.length > 0 ? Math.round(fontSize * 1.5 + padding + 12) : 0
      const width = decoded.width + padding * 2
      const height = decoded.height + padding * 2 + captionHeight
      guardCanvas(width, height)
      const canvas = createCanvas(width, height)
      const context = context2d(canvas)
      context.fillStyle = background
      context.fillRect(0, 0, width, height)
      const imageX = padding
      const imageY = padding
      if (shadow) {
        context.save()
        context.shadowColor = "rgba(33, 29, 23, 0.3)"
        context.shadowBlur = Math.round(Math.max(12, Math.min(width, height) * 0.045))
        context.shadowOffsetY = Math.round(Math.max(4, padding * 0.25))
        roundedRect(context, imageX, imageY, decoded.width, decoded.height, radius)
        context.fillStyle = "#FFFFFF"
        context.fill()
        context.restore()
      }
      context.save()
      roundedRect(context, imageX, imageY, decoded.width, decoded.height, radius)
      context.clip()
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = "high"
      context.drawImage(decoded.source, imageX, imageY, decoded.width, decoded.height)
      context.restore()
      if (caption.length > 0) {
        context.font = `600 ${fontSize}px "Public Sans", system-ui, sans-serif`
        const available = width - padding * 2
        let measured = context.measureText(caption).width
        while (measured > available && fontSize > 10) {
          fontSize -= 1
          context.font = `600 ${fontSize}px "Public Sans", system-ui, sans-serif`
          measured = context.measureText(caption).width
        }
        context.fillStyle = inkFor(background)
        context.textAlign = "center"
        context.textBaseline = "middle"
        context.fillText(caption, width / 2, imageY + decoded.height + captionHeight / 2)
      }
      const encoded = await encodeCanvas(canvas, "png")
      const name = withSuffix(file.name, "-framed", encoded.extension)
      return {
        files: [encodedFile(name, encoded)],
        text: `Framed ${file.name} at ${width}×${height} with ${padding}px padding${caption.length > 0 ? ` and the caption “${caption}”` : ""}${shadow ? " and a soft shadow" : ""}.`,
      }
    } finally {
      decoded.close()
    }
  },
  "Framed",
)

const imageCompare = defineTool(
  "image-compare",
  async (input) => {
    const firstFile = input.files[0]
    if (firstFile === undefined) return fail("Choose two images to compare.")
    if (!isImageFile(firstFile)) {
      return fail(
        `${firstFile.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, AVIF, GIF, or SVG.`,
      )
    }
    const secondFile = input.files[1]
    const first = await decodeImage(firstFile)
    let second: DecodedImage | undefined
    try {
      if (secondFile !== undefined) {
        if (!isImageFile(secondFile)) {
          fail(
            `${secondFile.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, AVIF, GIF, or SVG.`,
          )
        }
        second = await decodeImage(secondFile)
      }
      const other = second ?? first
      const width = first.width
      const height = first.height
      guardCanvas(width, height)
      const firstCanvas = canvasFromImage(first, width, height)
      const secondCanvas = canvasFromImage(other, width, height)
      const firstPixels = context2d(firstCanvas, true).getImageData(0, 0, width, height)
      const secondPixels = context2d(secondCanvas, true).getImageData(0, 0, width, height)
      const firstData = firstPixels.data
      const secondData = secondPixels.data
      const difference = new Uint8ClampedArray(firstData.length)
      let totalDifference = 0
      let maxDifference = 0
      let changed = 0
      for (let index = 0; index < firstData.length; index += 4) {
        const dr = Math.abs((firstData[index] ?? 0) - (secondData[index] ?? 0))
        const dg = Math.abs((firstData[index + 1] ?? 0) - (secondData[index + 1] ?? 0))
        const db = Math.abs((firstData[index + 2] ?? 0) - (secondData[index + 2] ?? 0))
        const average = (dr + dg + db) / 3
        const strongest = Math.max(dr, dg, db)
        totalDifference += average
        if (strongest > maxDifference) maxDifference = strongest
        if (strongest > 8) changed += 1
        difference[index] = Math.min(255, dr * 3)
        difference[index + 1] = Math.min(255, dg * 3)
        difference[index + 2] = Math.min(255, db * 3)
        difference[index + 3] = 255
      }
      const mode = optionString(input, "mode", "side-by-side")
      const gap = Math.round(clamp(optionNumber(input, "gap", 16), 0, 64))
      let output: HTMLCanvasElement
      if (mode === "difference") {
        output = createCanvas(width, height)
        context2d(output).putImageData(new ImageData(difference, width, height), 0, 0)
      } else {
        guardCanvas(width * 2 + gap, height)
        output = createCanvas(width * 2 + gap, height)
        const context = context2d(output)
        context.fillStyle = "#F4F0E8"
        context.fillRect(0, 0, output.width, output.height)
        context.drawImage(firstCanvas, 0, 0)
        context.drawImage(secondCanvas, width + gap, 0)
      }
      const encoded = await encodeCanvas(output, "png")
      const suffix = mode === "difference" ? "-difference" : "-side-by-side"
      const name = withSuffix(firstFile.name, suffix, encoded.extension)
      const hashOf = async (file: File): Promise<string> => {
        if (file.size > 50_000_000) return ""
        try {
          return await sha256Hex(await file.arrayBuffer())
        } catch {
          return ""
        }
      }
      const hashA = await hashOf(firstFile)
      const hashB = secondFile === undefined ? hashA : await hashOf(secondFile)
      const fingerprint = (hash: string): string =>
        hash.length > 0 ? `${hash.slice(0, 12)}…` : "unavailable"
      const pixelCount = width * height
      const mean = pixelCount === 0 ? 0 : totalDifference / pixelCount
      const changedPercent = pixelCount === 0 ? 0 : (changed / pixelCount) * 100
      const lines = [
        mode === "difference"
          ? `Difference view: ${width}×${height}`
          : `Side by side: ${width}×${height} each`,
        `${firstFile.name} vs ${secondFile?.name ?? firstFile.name}`,
        ...(secondFile === undefined
          ? ["Only one image was staged, so it was compared with itself."]
          : []),
        ...(secondFile !== undefined && (other.width !== width || other.height !== height)
          ? [
              `The second image was scaled from ${other.width}×${other.height} to ${width}×${height}.`,
            ]
          : []),
        ...(input.files.length > 2 ? ["Only the first two staged images were used."] : []),
        "",
        `SHA-256 A: ${fingerprint(hashA)}`,
        `SHA-256 B: ${fingerprint(hashB)}`,
        ...(hashA.length > 0 && hashB.length > 0
          ? [hashA === hashB ? "Files are byte-identical." : "Files differ byte-for-byte."]
          : []),
        "",
        `Mean pixel difference: ${mean.toFixed(1)} / 255`,
        `Maximum channel difference: ${maxDifference}`,
        `Pixels changed: ${changedPercent.toFixed(1)}%`,
        ...(mode === "difference" ? ["Differences are amplified 3× in the preview."] : []),
      ]
      return {
        files: [encodedFile(name, encoded)],
        text: lines.join("\n"),
      }
    } finally {
      second?.close()
      first.close()
    }
  },
  "Compared",
)

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "image-resize": imageResize,
  "image-convert": imageConvert,
  "image-compress": imageCompress,
  "image-crop": imageCrop,
  "image-rotate": imageRotate,
  "image-watermark": imageWatermark,
  "image-to-base64": imageToBase64,
  "image-palette": imagePalette,
  "favicon-generator": faviconGenerator,
  "remove-background": removeBackground,
  "screenshot-studio": screenshotStudio,
  "image-compare": imageCompare,
}
