import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import type { PDFDocument, PDFImage } from "pdf-lib"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  clamp,
  formatBytes,
  hexColor,
  outputNameFor,
  pdfFile,
  pdfInputError,
  savePdf,
  withSuffix,
} from "../_shared/pdf.ts"

type ImagesValues = ValuesOf<typeof meta.fields>

const PNG_MIME = "image/png"
const JPEG_MIME = "image/jpeg"
const MAX_RENDER_SIDE = 12_000
const MAX_RENDER_PIXELS = 40_000_000

const IMAGE_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
}

const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index + 1).toLowerCase()
}

const imageMimeOf = (file: File): string => {
  const declared = file.type.toLowerCase()
  if (declared === "image/jpg") return JPEG_MIME
  if (declared.startsWith("image/")) return declared
  return IMAGE_MIME_BY_EXTENSION[extensionOf(file.name)] ?? ""
}

const isImageFile = (file: File): boolean => imageMimeOf(file).startsWith("image/")

const requireImageFile = (file: File): File => {
  if (!isImageFile(file)) {
    pdfInputError(
      `${file.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, GIF, BMP, or SVG.`,
    )
  }
  return file
}

const guardImage = (width: number, height: number, name: string): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    pdfInputError(`${name} has no visible pixels.`)
  }
  if (width > MAX_RENDER_SIDE || height > MAX_RENDER_SIDE || width * height > MAX_RENDER_PIXELS) {
    pdfInputError(
      `${name} is ${Math.round(width).toLocaleString()} × ${Math.round(height).toLocaleString()} pixels. Resize it below ${MAX_RENDER_SIDE.toLocaleString()} px per side first.`,
    )
  }
}

const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

const context2d = (canvas: HTMLCanvasElement): CanvasRenderingContext2D => {
  const context =
    canvas.getContext("2d") ?? pdfInputError("Canvas 2D is unavailable in this browser.")
  return context
}

const canvasBlob = (canvas: HTMLCanvasElement, mime: string): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(
          new Error(
            "The browser could not encode this page. Try a smaller DPI or a different format.",
          ),
        )
        return
      }
      resolve(blob)
    }, mime)
  })

const canvasBytes = async (canvas: HTMLCanvasElement, mime: string): Promise<Uint8Array> => {
  const blob = await canvasBlob(canvas, mime)
  if (blob.type.length > 0 && blob.type !== mime) {
    pdfInputError(`This browser encoded ${mime} as ${blob.type}. Try a different output format.`)
  }
  return new Uint8Array(await blob.arrayBuffer())
}

interface DecodedRaster {
  readonly source: CanvasImageSource
  readonly width: number
  readonly height: number
  readonly close: () => void
}

const decodeRaster = async (file: File): Promise<DecodedRaster> => {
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
  const url = URL.createObjectURL(file)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = "async"
    image.onload = () => {
      const width = image.naturalWidth || image.width
      const height = image.naturalHeight || image.height
      if (width < 1 || height < 1) {
        URL.revokeObjectURL(url)
        reject(new Error(`${file.name} has no visible pixels.`))
        return
      }
      resolve({ source: image, width, height, close: () => URL.revokeObjectURL(url) })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`${file.name} could not be decoded as an image.`))
    }
    image.src = url
  })
}

const rasterBytes = async (
  file: File,
): Promise<{ bytes: Uint8Array; width: number; height: number }> => {
  const decoded = await decodeRaster(file).catch((cause: unknown) => {
    const message = cause instanceof Error ? cause.message : `${file.name} could not be decoded.`
    return pdfInputError(message)
  })
  try {
    guardImage(decoded.width, decoded.height, file.name)
    const canvas = createCanvas(decoded.width, decoded.height)
    context2d(canvas).drawImage(decoded.source, 0, 0, decoded.width, decoded.height)
    return {
      bytes: await canvasBytes(canvas, PNG_MIME),
      width: decoded.width,
      height: decoded.height,
    }
  } finally {
    decoded.close()
  }
}

const embedImage = async (
  document: PDFDocument,
  file: File,
): Promise<{ readonly image: PDFImage; readonly width: number; readonly height: number }> => {
  const mime = imageMimeOf(file)
  try {
    if (mime === JPEG_MIME) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const image = await document.embedJpg(bytes)
      return { image, width: image.width, height: image.height }
    }
    if (mime === PNG_MIME) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const image = await document.embedPng(bytes)
      return { image, width: image.width, height: image.height }
    }
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : "the image could not be parsed."
    return pdfInputError(`${file.name} could not be read as an image. ${detail}`)
  }
  const raster = await rasterBytes(file)
  const image = await document.embedPng(raster.bytes)
  return { image, width: raster.width, height: raster.height }
}

const inspect = async (file: File) => {
  try {
    const decoded = await decodeRaster(file)
    try {
      return [{ label: "Size", value: `${decoded.width} × ${decoded.height}` }]
    } finally {
      decoded.close()
    }
  } catch {
    return [{ label: "Size", value: "unreadable" }]
  }
}

const combine = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: ImagesValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) pdfInputError("Stage at least one image.")
  const { PDFDocument, rgb } = await import("pdf-lib")
  const output = await PDFDocument.create()
  const pageSize = input.values.pageSize
  const orientation = input.values.orientation
  const fit = input.values.fit
  const margin = clamp(input.values.margin, 0, 120)
  const background = hexColor(input.values.background, "#FFFFFF")
  const paper = rgb(background.r / 255, background.g / 255, background.b / 255)
  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / input.files.length) * 85), `Placing ${file.name}`)
    requireImageFile(file)
    const source = await embedImage(output, file)
    let width: number
    let height: number
    if (pageSize === "a4" || pageSize === "letter") {
      const base =
        pageSize === "letter" ? { width: 612, height: 792 } : { width: 595.28, height: 841.89 }
      const landscape =
        orientation === "landscape" || (orientation === "auto" && source.width > source.height)
      width = landscape ? base.height : base.width
      height = landscape ? base.width : base.height
    } else {
      width = source.width + margin * 2
      height = source.height + margin * 2
    }
    const page = output.addPage([width, height])
    page.drawRectangle({ x: 0, y: 0, width, height, color: paper })
    const availableWidth = Math.max(1, width - margin * 2)
    const availableHeight = Math.max(1, height - margin * 2)
    const scale =
      fit === "cover"
        ? Math.max(availableWidth / source.width, availableHeight / source.height)
        : Math.min(availableWidth / source.width, availableHeight / source.height)
    const drawWidth = source.width * scale
    const drawHeight = source.height * scale
    page.drawImage(source.image, {
      x: (width - drawWidth) / 2,
      y: (height - drawHeight) / 2,
      width: drawWidth,
      height: drawHeight,
    })
  }
  const first = input.files[0]
  const fallback = withSuffix(
    first?.name ?? "images",
    input.files.length > 1 ? "-images" : "",
    "pdf",
  )
  const name = outputNameFor(input.values.outputName, fallback, "pdf")
  progress(95, "Writing PDF")
  abortIfNeeded(signal)
  const bytes = await savePdf(output)
  progress(100, "Done")
  const sizeLabel =
    pageSize === "a4" ? "A4" : pageSize === "letter" ? "Letter" : "fit to each image"
  const orientationLabel =
    pageSize === "fit" ? "" : orientation === "auto" ? "auto orientation" : orientation
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Combined ${input.files.length} image${input.files.length === 1 ? "" : "s"} into ${name}.`,
      `${input.files.length} page${input.files.length === 1 ? "" : "s"} · ${sizeLabel}${orientationLabel.length > 0 ? ` ${orientationLabel}` : ""} · ${fit} fit · ${formatBytes(bytes.length)}.`,
      "Images stay in the order they were staged.",
    ].join("\n"),
  }
}

/**
 * This is the one PDF job that runs on the main thread: SVG and some older
 * containers are decoded through `<img>` and a 2D canvas, neither of which a
 * dedicated worker has. PNG and JPEG still embed directly, so the common case
 * never touches a canvas.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not combine these images", async () =>
      combine(input, ctx.progress, ctx.signal),
    ),
})
