import { B, defineJob, type Block, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  canvasBlob,
  catchImageInput,
  clamp,
  context2d,
  createCanvas,
  decodeImage,
  fileStem,
  formatBytes,
  guardCanvas,
  ImageInputError,
  inspectImageDimensions,
  requireImageFile,
} from "../_shared/image.ts"
import { ensureZipName, sanitizeFileName, uniqueZipPath, zipBytes } from "../_shared/zip.ts"

type BatchValues = ValuesOf<typeof meta.fields>
type BatchFormat = "webp" | "jpeg" | "png"

interface FormatInfo {
  readonly label: string
  readonly mime: string
  readonly extension: string
}

const FORMAT_INFO: Readonly<Record<BatchFormat, FormatInfo>> = {
  webp: { label: "WebP", mime: "image/webp", extension: "webp" },
  jpeg: { label: "JPEG", mime: "image/jpeg", extension: "jpg" },
  png: { label: "PNG", mime: "image/png", extension: "png" },
}

export const batchFormat = (value: string): BatchFormat => {
  const normal = value.toLowerCase()
  if (normal === "jpeg" || normal === "jpg") return "jpeg"
  return normal === "png" ? "png" : "webp"
}

/** Scale down to fit the maximum width, but never enlarge. */
export const batchDimensions = (
  width: number,
  height: number,
  maxWidth: number,
): { readonly width: number; readonly height: number } => {
  const limit = clamp(Math.round(maxWidth), 16, 10_000)
  const scale = width > limit ? limit / width : 1
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  }
}

/** The frozen archive entry name, sanitized so it cannot escape the ZIP. */
export const batchEntryName = (fileName: string, extension: string): string =>
  sanitizeFileName(`${fileStem(fileName)}.${extension}`, `image.${extension}`)

export const batchArchiveName = (value: string): string => ensureZipName(value, "batch-images.zip")

const messageOf = (cause: unknown): string =>
  cause instanceof Error && cause.message.trim().length > 0
    ? cause.message
    : "The file could not be read."

const encodeBatchImage = async (
  decoded: Awaited<ReturnType<typeof decodeImage>>,
  info: FormatInfo,
  maxWidth: number,
  quality: number,
): Promise<{ readonly blob: Blob; readonly width: number; readonly height: number }> => {
  const size = batchDimensions(decoded.width, decoded.height, maxWidth)
  guardCanvas(size.width, size.height)
  const canvas = createCanvas(size.width, size.height)
  const context = context2d(canvas)
  if (info.mime === "image/jpeg") {
    context.fillStyle = "#FFFFFF"
    context.fillRect(0, 0, size.width, size.height)
  }
  context.imageSmoothingEnabled = true
  context.imageSmoothingQuality = "high"
  context.drawImage(decoded.source, 0, 0, size.width, size.height)
  const blob = await canvasBlob(
    canvas,
    info.mime,
    info.mime === "image/png" ? undefined : clamp(quality, 1, 100) / 100,
  )
  return { blob, width: size.width, height: size.height }
}

const processBatch = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: BatchValues },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) throw new ImageInputError("Stage one or more images.")
  const format = batchFormat(input.values.format)
  const info = FORMAT_INFO[format]
  const maxWidth = clamp(Math.round(input.values.maxWidth), 16, 10_000)
  const quality = clamp(Math.round(input.values.quality), 1, 100)
  const archiveName = batchArchiveName(input.values.archiveName)
  const used = new Set<string>()
  const entries: Array<{ readonly name: string; readonly bytes: Uint8Array }> = []
  const records: Array<{
    readonly input: string
    readonly output: string
    readonly dimensions: string
    readonly before: string
    readonly after: string
  }> = []
  const failures: Array<string> = []
  let sourceBytes = 0
  let outputBytes = 0

  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / input.files.length) * 85), `Processing ${file.name}`)
    let decoded: Awaited<ReturnType<typeof decodeImage>> | undefined
    try {
      requireImageFile(file)
      decoded = await decodeImage(file)
      const encoded = await encodeBatchImage(decoded, info, maxWidth, quality)
      const bytes = new Uint8Array(await encoded.blob.arrayBuffer())
      const name = uniqueZipPath(batchEntryName(file.name, info.extension), used)
      entries.push({ name, bytes })
      records.push({
        input: file.name,
        output: name,
        dimensions: `${decoded.width}×${decoded.height} → ${encoded.width}×${encoded.height}`,
        before: formatBytes(file.size),
        after: formatBytes(bytes.byteLength),
      })
      sourceBytes += file.size
      outputBytes += bytes.byteLength
    } catch (cause) {
      if (signal.aborted) throw cause
      failures.push(`${file.name}: ${messageOf(cause)}`)
    } finally {
      decoded?.close()
    }
  }

  if (entries.length === 0) {
    const body = [
      `0 of ${input.files.length} images processed. No ZIP was created.`,
      "",
      "Skipped:",
      ...failures.map((line) => `- ${line}`),
      "",
      "Nothing was uploaded. Try a PNG, JPEG, WebP, GIF, or SVG and run again.",
    ].join("\n")
    return {
      blocks: [B.notice("error", "No images could be processed", body)],
      primaryText: body,
    }
  }

  abortIfNeeded(signal)
  progress(95, "Writing ZIP")
  const zipped = await zipBytes(entries)
  abortIfNeeded(signal)
  const outputFile = new File([Uint8Array.from(zipped)], archiveName, { type: "application/zip" })
  const summary = `Batch Image Processor · ${info.label} · max ${maxWidth}px · quality ${quality}%`
  const totals = `${records.length} of ${input.files.length} images processed · ${formatBytes(
    sourceBytes,
  )} → ${formatBytes(outputBytes)}`
  const zipLine = `ZIP: ${archiveName} (${formatBytes(zipped.byteLength)})`
  const recordLines = records.map(
    (record) =>
      `${record.input} → ${record.output} · ${record.dimensions} · ${record.before} → ${record.after}`,
  )
  const lines = [
    summary,
    totals,
    zipLine,
    "",
    ...recordLines,
    ...(failures.length > 0 ? ["", "Skipped:", ...failures.map((line) => `- ${line}`)] : []),
    "",
    "One bad file does not stop the rest.",
  ]
  const blocks: Array<Block> = [
    B.stats([
      ["Processed", `${records.length} of ${input.files.length}`],
      ["Source", formatBytes(sourceBytes)],
      ["Output", formatBytes(outputBytes)],
      ["ZIP", formatBytes(zipped.byteLength)],
    ]),
    B.table(
      ["Input", "Output", "Dimensions", "Before", "After"],
      records.map((record) => [
        record.input,
        record.output,
        record.dimensions,
        record.before,
        record.after,
      ]),
    ),
  ]
  if (failures.length > 0) {
    blocks.push(
      B.notice(
        "warn",
        `${failures.length} ${failures.length === 1 ? "image was" : "images were"} skipped`,
        failures.join("\n"),
      ),
    )
  }
  progress(100, "Done")
  return {
    blocks: [B.file(archiveName, "application/zip", outputFile), ...blocks],
    primaryText: lines.join("\n"),
  }
}

/**
 * A batch needs the browser's image decoder and canvas encoder, so it runs on
 * the main thread. One unreadable file is isolated and listed; the rest of the
 * ZIP still finishes.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectImageDimensions,
  run: (input, ctx) =>
    catchImageInput(ctx.signal, "Could not process these images", async () =>
      processBatch(input, ctx.progress, ctx.signal),
    ),
})
