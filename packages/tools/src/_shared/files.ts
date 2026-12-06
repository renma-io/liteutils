import { B, type Result } from "@liteutils/toolkit"
import { hexFromBytes } from "./bytes.ts"
import {
  abortIfNeeded,
  FileInputError,
  messageOf,
} from "./input.ts"

/**
 * File-reading and signature helpers shared by the Desk inspectors.
 *
 * Detection is deliberately local and conservative: it recognises the common
 * image, document, archive, audio, video and executable signatures the frozen
 * Desk pages handled. The extension is never trusted; it is only used to point
 * out a mismatch.
 */

export type OwnedBytes = Uint8Array<ArrayBuffer>

const HASH_ALGORITHMS = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"] as const
export type HashAlgorithm = (typeof HASH_ALGORITHMS)[number]

export const hashAlgorithm = (value: string, fallback: HashAlgorithm = "SHA-256"): HashAlgorithm => {
  const normal = value.trim().toUpperCase()
  return HASH_ALGORITHMS.find((algorithm) => algorithm === normal) ?? fallback
}

export const readWholeFile = async (file: File): Promise<OwnedBytes> =>
  new Uint8Array(await file.arrayBuffer())

export const readHead = async (file: File, length: number): Promise<OwnedBytes> =>
  new Uint8Array(await file.slice(0, Math.max(0, length)).arrayBuffer())

export const relativePathOf = (file: File): string => {
  const value: unknown = file.webkitRelativePath
  return typeof value === "string" ? value : ""
}

export const digestHex = async (
  algorithm: HashAlgorithm,
  bytes: Uint8Array,
): Promise<string> => {
  const digest = await crypto.subtle.digest(algorithm, Uint8Array.from(bytes))
  return hexFromBytes(new Uint8Array(digest))
}

export const hexBytes = (bytes: Uint8Array, limit = bytes.length): string =>
  [...bytes.subarray(0, Math.min(limit, bytes.length))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join(" ")

const asciiAt = (bytes: Uint8Array, offset: number, length: number): string => {
  let value = ""
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index] ?? 0)
  }
  return value
}

export const hasSignature = (
  bytes: Uint8Array,
  offset: number,
  signature: ReadonlyArray<number>,
): boolean => signature.every((value, index) => (bytes[offset + index] ?? -1) === value)

export const isZipSignature = (bytes: Uint8Array): boolean =>
  hasSignature(bytes, 0, [0x50, 0x4b, 0x03, 0x04]) ||
  hasSignature(bytes, 0, [0x50, 0x4b, 0x05, 0x06]) ||
  hasSignature(bytes, 0, [0x50, 0x4b, 0x07, 0x08])

export interface DetectedType {
  readonly label: string
  readonly mime: string
}

export const UNKNOWN_TYPE: DetectedType = {
  label: "Unknown",
  mime: "application/octet-stream",
}

export const detectType = (bytes: Uint8Array): DetectedType => {
  if (hasSignature(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { label: "PNG image", mime: "image/png" }
  }
  if (hasSignature(bytes, 0, [0xff, 0xd8, 0xff])) {
    return { label: "JPEG image", mime: "image/jpeg" }
  }
  const gif = asciiAt(bytes, 0, 6)
  if (gif === "GIF87a" || gif === "GIF89a") {
    return { label: "GIF image", mime: "image/gif" }
  }
  if (asciiAt(bytes, 0, 5) === "%PDF-") {
    return { label: "PDF document", mime: "application/pdf" }
  }
  if (isZipSignature(bytes)) {
    return { label: "ZIP archive", mime: "application/zip" }
  }
  if (hasSignature(bytes, 0, [0x1f, 0x8b])) {
    return { label: "GZIP archive", mime: "application/gzip" }
  }
  if (asciiAt(bytes, 0, 4) === "RIFF" && asciiAt(bytes, 8, 4) === "WAVE") {
    return { label: "WAV audio", mime: "audio/wav" }
  }
  if (
    asciiAt(bytes, 0, 3) === "ID3" ||
    ((bytes[0] ?? 0) === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
  ) {
    return { label: "MP3 audio", mime: "audio/mpeg" }
  }
  if (asciiAt(bytes, 4, 4) === "ftyp") {
    return { label: "MP4 video", mime: "video/mp4" }
  }
  if (hasSignature(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    const header = new TextDecoder("latin1").decode(bytes.subarray(0, Math.min(bytes.length, 64)))
    return header.toLowerCase().includes("matroska")
      ? { label: "Matroska video", mime: "video/x-matroska" }
      : { label: "WebM video", mime: "video/webm" }
  }
  if (hasSignature(bytes, 0, [0x7f, 0x45, 0x4c, 0x46])) {
    return { label: "ELF binary", mime: "application/x-elf" }
  }
  return UNKNOWN_TYPE
}

/** The MIME an extension usually promises, for a mismatch warning only. */
export const EXPECTED_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".zip": "application/zip",
  ".gz": "application/gzip",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".elf": "application/x-elf",
}

export const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index).toLowerCase()
}

export const baseNameOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? name : name.slice(0, index)
}

/**
 * Expected bad input becomes a notice block, while an abort still cancels the
 * job and an unexpected error still fails it.
 */
export const catchFileInput = async (
  signal: AbortSignal,
  title: string,
  work: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await work()
  } catch (cause) {
    if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
    if (cause instanceof FileInputError) {
      return { blocks: [B.notice("error", title, cause.message)] }
    }
    throw cause
  }
}

export { abortIfNeeded, FileInputError, messageOf }
