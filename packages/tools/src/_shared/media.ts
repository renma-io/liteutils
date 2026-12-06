import { B, fmt, type Result } from "@liteutils/toolkit"
import { abortIfNeeded, FileInputError } from "./input.ts"

/**
 * Shared media primitives copied from the frozen
 * `packages/tools-catalog/src/impl/media.ts`.
 *
 * The module only touches the DOM when a helper is called, so meta files and
 * the Node test suite can import it. Audio decoding lives in `audio.ts` and
 * the video/GIF pipeline lives in `video.ts`.
 */

export type VideoFormat = "webm" | "mp4"

export interface PcmAudio {
  readonly sampleRate: number
  readonly channels: ReadonlyArray<Float32Array>
  readonly duration: number
}

export interface AudioRange {
  readonly start: number
  readonly end: number
}

export interface ZipEntryBytes {
  readonly name: string
  readonly bytes: Uint8Array
}

export const AUDIO_EXTENSIONS: ReadonlySet<string> = new Set([
  "mp3",
  "wav",
  "wave",
  "m4a",
  "aac",
  "ogg",
  "oga",
  "opus",
  "flac",
  "weba",
])

export const VIDEO_EXTENSIONS: ReadonlySet<string> = new Set([
  "mp4",
  "m4v",
  "webm",
  "mov",
  "ogv",
  "mkv",
])

/** The frozen media jobs store at most a hundred seconds. */
export const MAX_VIDEO_SECONDS = 100
export const MAX_GIF_FRAMES = 300
export const MAX_VIDEO_PIXELS = 8_294_400

/** An expected media-input problem; jobs turn it into a notice block. */
export class MediaInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "MediaInputError"
  }
}

export const mediaInputError = (message: string): never => {
  throw new MediaInputError(message)
}

/**
 * Expected bad input or an unsupported browser becomes a notice block
 * (Definition of Done §5). An abort still cancels the job, and a programming
 * error still fails it.
 */
export const catchMediaInput = async (
  signal: AbortSignal,
  title: string,
  work: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await work()
  } catch (cause) {
    if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
    if (cause instanceof MediaInputError || cause instanceof FileInputError) {
      return { blocks: [B.notice("error", title, cause.message)] }
    }
    throw cause
  }
}

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

export const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index + 1).toLowerCase()
}

export const baseName = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

export const withSuffix = (name: string, suffix: string, extension: string): string =>
  `${baseName(name)}${suffix}.${extension}`

export const isAudioFile = (file: File): boolean =>
  file.type.toLowerCase().startsWith("audio/") || AUDIO_EXTENSIONS.has(extensionOf(file.name))

export const isVideoFile = (file: File): boolean =>
  file.type.toLowerCase().startsWith("video/") || VIDEO_EXTENSIONS.has(extensionOf(file.name))

export const isGifFile = (file: File): boolean =>
  file.type.toLowerCase() === "image/gif" || extensionOf(file.name) === "gif"

export const requireMedia = (
  files: ReadonlyArray<File>,
  message: string,
): File => {
  const file = files[0]
  if (file === undefined) throw new MediaInputError(message)
  if (!isAudioFile(file) && !isVideoFile(file)) {
    mediaInputError(
      `${file.name} is not audio or video this tool can read. Choose an MP3, M4A, Ogg, FLAC, WAV, MP4, WebM, or MOV file.`,
    )
  }
  return file
}

export const requireVideo = (
  files: ReadonlyArray<File>,
  message: string,
): File => {
  const file = files[0]
  if (file === undefined) throw new MediaInputError(message)
  if (!isVideoFile(file)) {
    mediaInputError(
      `${file.name} is not a video this tool can read. Choose an MP4, WebM, or MOV file.`,
    )
  }
  return file
}

export const timecode = (seconds: number): string => {
  const tenths = Math.max(0, Math.round(seconds * 10))
  const minutes = Math.floor(tenths / 600)
  const remainder = (tenths % 600) / 10
  return `${minutes}:${remainder.toFixed(1).padStart(4, "0")}`
}

export const channelLabel = (count: number): string => {
  if (count <= 1) return "mono"
  if (count === 2) return "stereo"
  return `${count} channels → stereo`
}

/** The frozen range rules: an end of 0 means "to the end of the file". */
export const resolveRange = (
  duration: number,
  startValue: number,
  endValue: number,
): AudioRange => {
  if (!Number.isFinite(duration) || duration <= 0) {
    return mediaInputError("The file did not report a usable duration. Try another file.")
  }
  const requestedStart = Number.isFinite(startValue) ? Math.max(0, startValue) : 0
  if (requestedStart >= duration) {
    return mediaInputError(`The start is past the end of this file (${timecode(duration)}).`)
  }
  const start = clamp(requestedStart, 0, duration - 0.001)
  const requestedEnd = Number.isFinite(endValue) ? endValue : 0
  const end = requestedEnd === 0 ? duration : Math.min(requestedEnd, duration)
  if (end - start < 0.05) {
    return mediaInputError(
      "The selected range is empty. Make the end at least a little later than the start, or use 0 for the end.",
    )
  }
  return { start, end }
}

export const blobPartOf = (bytes: Uint8Array): BlobPart => {
  const buffer = bytes.buffer
  if (
    buffer instanceof ArrayBuffer &&
    bytes.byteOffset === 0 &&
    bytes.byteLength === buffer.byteLength
  ) {
    return buffer
  }
  return new Uint8Array(bytes).buffer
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
  if (context === null) {
    return mediaInputError("Canvas 2D is unavailable in this browser.")
  }
  return context
}

export const canvasBlob = (canvas: HTMLCanvasElement, mime = "image/png"): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob === null) {
        reject(
          new MediaInputError(
            "The browser could not encode this image. Try a smaller canvas size.",
          ),
        )
        return
      }
      resolve(blob)
    }, mime)
  })

export const pngBytes = async (canvas: HTMLCanvasElement): Promise<Uint8Array> => {
  const blob = await canvasBlob(canvas)
  return new Uint8Array(await blob.arrayBuffer())
}

export const mediaBytesFile = (
  name: string,
  mime: string,
  bytes: Uint8Array,
): File => new File([blobPartOf(bytes)], name, { type: mime })

export const fileSizeLabel = (file: File): string => fmt.bytes(file.size)

export { abortIfNeeded }
