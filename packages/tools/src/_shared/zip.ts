import type { UnzipFileInfo } from "fflate"
import { concatBytes } from "./bytes.ts"
import { fileInputError, messageOf } from "./input.ts"

/**
 * Shared ZIP writing and reading.
 *
 * The deterministic writer is used by the batch and favicon jobs: the ZIP
 * container is a header, a central directory and raw deflate streams, and the
 * platform already supplies `CompressionStream("deflate-raw")`. When that
 * stream is unavailable the entry is stored instead, so the archive stays
 * valid in every browser that can run the rest of the tool.
 *
 * The Desk archive jobs need to read arbitrary ZIPs, honour a compression
 * level and refuse archive bombs. Those paths load `fflate` lazily, so a job
 * that only writes an image batch does not pay for the reader.
 */

export interface ZipEntry {
  readonly name: string
  readonly bytes: Uint8Array
}

const LOCAL_SIGNATURE = 0x04034b50
const CENTRAL_SIGNATURE = 0x02014b50
const END_SIGNATURE = 0x06054b50
const UTF8_FLAG = 0x0800
const VERSION = 20
/** 1980-01-01, the earliest DOS date; keeps the archive deterministic. */
const DOS_DATE = 0x0021
const DOS_TIME = 0

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) === 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    }
    table[index] = value >>> 0
  }
  return table
})()

/** CRC-32/ISO-HDLC, the checksum every ZIP reader verifies. */
export const crc32 = (bytes: Uint8Array): number => {
  let value = 0xffffffff
  for (const byte of bytes) {
    value = (CRC_TABLE[(value ^ byte) & 0xff] ?? 0) ^ (value >>> 8)
  }
  return (value ^ 0xffffffff) >>> 0
}

const deflateRaw = async (bytes: Uint8Array): Promise<Uint8Array | undefined> => {
  if (bytes.length === 0 || typeof CompressionStream === "undefined") return undefined
  try {
    const stream = new Blob([Uint8Array.from(bytes)])
      .stream()
      .pipeThrough(new CompressionStream("deflate-raw"))
    const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
    return compressed.byteLength < bytes.byteLength ? compressed : undefined
  } catch {
    return undefined
  }
}

interface PreparedEntry {
  readonly name: Uint8Array
  readonly crc: number
  readonly method: 0 | 8
  readonly compressed: Uint8Array
  readonly uncompressed: Uint8Array
  readonly offset: number
}

const localHeader = (entry: PreparedEntry): Uint8Array => {
  const header = new Uint8Array(30 + entry.name.byteLength)
  const view = new DataView(header.buffer)
  view.setUint32(0, LOCAL_SIGNATURE, true)
  view.setUint16(4, VERSION, true)
  view.setUint16(6, UTF8_FLAG, true)
  view.setUint16(8, entry.method, true)
  view.setUint16(10, DOS_TIME, true)
  view.setUint16(12, DOS_DATE, true)
  view.setUint32(14, entry.crc, true)
  view.setUint32(18, entry.compressed.byteLength, true)
  view.setUint32(22, entry.uncompressed.byteLength, true)
  view.setUint16(26, entry.name.byteLength, true)
  view.setUint16(28, 0, true)
  header.set(entry.name, 30)
  return concatBytes(header, entry.compressed)
}

const centralHeader = (entry: PreparedEntry): Uint8Array => {
  const header = new Uint8Array(46 + entry.name.byteLength)
  const view = new DataView(header.buffer)
  view.setUint32(0, CENTRAL_SIGNATURE, true)
  view.setUint16(4, VERSION, true)
  view.setUint16(6, VERSION, true)
  view.setUint16(8, UTF8_FLAG, true)
  view.setUint16(10, entry.method, true)
  view.setUint16(12, DOS_TIME, true)
  view.setUint16(14, DOS_DATE, true)
  view.setUint32(16, entry.crc, true)
  view.setUint32(20, entry.compressed.byteLength, true)
  view.setUint32(24, entry.uncompressed.byteLength, true)
  view.setUint16(28, entry.name.byteLength, true)
  view.setUint16(30, 0, true)
  view.setUint16(32, 0, true)
  view.setUint16(34, 0, true)
  view.setUint16(36, 0, true)
  view.setUint32(38, 0, true)
  view.setUint32(42, entry.offset, true)
  header.set(entry.name, 46)
  return header
}

const endRecord = (count: number, centralSize: number, centralOffset: number): Uint8Array => {
  const record = new Uint8Array(22)
  const view = new DataView(record.buffer)
  view.setUint32(0, END_SIGNATURE, true)
  view.setUint16(4, 0, true)
  view.setUint16(6, 0, true)
  view.setUint16(8, count, true)
  view.setUint16(10, count, true)
  view.setUint32(12, centralSize, true)
  view.setUint32(16, centralOffset, true)
  view.setUint16(20, 0, true)
  return record
}

/** Build a complete ZIP archive from named byte entries. */
export const zipBytes = async (entries: ReadonlyArray<ZipEntry>): Promise<Uint8Array> => {
  const encoder = new TextEncoder()
  const prepared: Array<PreparedEntry> = []
  let offset = 0
  for (const entry of entries) {
    const name = encoder.encode(entry.name)
    const compressed = await deflateRaw(entry.bytes)
    const preparedEntry: PreparedEntry = {
      name,
      crc: crc32(entry.bytes),
      method: compressed === undefined ? 0 : 8,
      compressed: compressed ?? entry.bytes,
      uncompressed: entry.bytes,
      offset,
    }
    const chunk = localHeader(preparedEntry)
    offset += chunk.byteLength
    prepared.push(preparedEntry)
  }
  const central = prepared.map(centralHeader)
  const centralSize = central.reduce((sum, header) => sum + header.byteLength, 0)
  return concatBytes(
    ...prepared.map(localHeader),
    ...central,
    endRecord(prepared.length, centralSize, offset),
  )
}

/**
 * The frozen batch and favicon helpers: strip characters that a ZIP or file
 * system rejects, collapse whitespace and trim leading/trailing dots.
 */
export const sanitizeFileName = (value: string, fallback: string): string => {
  const cleaned = value
    .replace(/[\\/:*?"<>|\p{Cc}]/gu, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .replace(/[. ]+$/, "")
  return cleaned.length > 0 ? cleaned : fallback
}

export const ensureZipName = (value: string, fallback: string): string => {
  const name = sanitizeFileName(value, fallback)
  return name.toLowerCase().endsWith(".zip") ? name : `${name}.zip`
}

/** Add `-2`, `-3` … so duplicate output names do not overwrite each other. */
export const uniqueZipPath = (path: string, used: Set<string>): string => {
  const candidate = path.length > 0 ? path : "file"
  if (!used.has(candidate.toLowerCase())) {
    used.add(candidate.toLowerCase())
    return candidate
  }
  const slash = candidate.lastIndexOf("/")
  const dot = candidate.lastIndexOf(".")
  const hasExtension = dot > slash + 1
  const stem = hasExtension ? candidate.slice(0, dot) : candidate
  const extension = hasExtension ? candidate.slice(dot) : ""
  let counter = 2
  for (;;) {
    const next = `${stem}-${counter}${extension}`
    if (!used.has(next.toLowerCase())) {
      used.add(next.toLowerCase())
      return next
    }
    counter += 1
  }
}

/** The frozen extraction-path rule: no empty, `.` or `..` segments. */
export const sanitizeZipPath = (value: string, fallback = "file"): string => {
  const path = value
    .replaceAll("\\", "/")
    .split("/")
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0 && segment !== "." && segment !== "..")
    .join("/")
  return path.length > 0 ? path : fallback
}

const ZIP_LEVELS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const
export type ZipLevel = (typeof ZIP_LEVELS)[number]

export const zipLevel = (value: number): ZipLevel => {
  const rounded = Math.round(Number.isFinite(value) ? value : 6)
  return ZIP_LEVELS[Math.min(9, Math.max(0, rounded))] ?? 6
}

/**
 * Write a ZIP with an explicit fflate deflate level. The async entry point
 * keeps a large archive from blocking the page when it runs on the main
 * thread, and `level: 0` stores every entry.
 */
export const zipAtLevel = async (
  entries: ReadonlyArray<ZipEntry>,
  level: number,
): Promise<Uint8Array<ArrayBuffer>> => {
  const { zip } = await import("fflate")
  const input: Record<string, Uint8Array> = {}
  for (const entry of entries) input[entry.name] = entry.bytes
  return new Promise<Uint8Array<ArrayBuffer>>((resolve, reject) => {
    zip(input, { level: zipLevel(level) }, (error, data) => {
      if (error !== null) {
        reject(new Error(`The ZIP could not be created: ${error.message}`))
        return
      }
      resolve(Uint8Array.from(data))
    })
  })
}

export interface ZipInspectEntry {
  readonly name: string
  readonly size: number
  readonly compressedSize: number
  readonly compression: number
}

export interface ZipReadLimits {
  readonly maxEntries: number
  readonly maxEntryBytes: number
  readonly maxTotalBytes: number
}

/**
 * Refuse archives that decompress beyond these limits. The check reads only
 * the central directory, so a tiny bomb never gets to allocate its payload.
 */
export const ZIP_READ_LIMITS: ZipReadLimits = {
  maxEntries: 4096,
  maxEntryBytes: 128 * 1024 * 1024,
  maxTotalBytes: 256 * 1024 * 1024,
}

const limitsFrom = (limits: Partial<ZipReadLimits> | undefined): ZipReadLimits => ({
  maxEntries: limits?.maxEntries ?? ZIP_READ_LIMITS.maxEntries,
  maxEntryBytes: limits?.maxEntryBytes ?? ZIP_READ_LIMITS.maxEntryBytes,
  maxTotalBytes: limits?.maxTotalBytes ?? ZIP_READ_LIMITS.maxTotalBytes,
})

type UnzipFilter = (file: UnzipFileInfo) => boolean

const unzipAsync = async (
  bytes: Uint8Array,
  filter?: UnzipFilter,
): Promise<Record<string, Uint8Array>> => {
  const { unzip } = await import("fflate")
  return new Promise<Record<string, Uint8Array>>((resolve, reject) => {
    try {
      unzip(
        bytes,
        filter === undefined ? {} : { filter },
        (error, data) => {
          if (error !== null) {
            reject(new Error(`This is not a readable ZIP archive: ${error.message}`))
            return
          }
          resolve(data)
        },
      )
    } catch (cause) {
      reject(cause instanceof Error ? cause : new Error(messageOf(cause)))
    }
  })
}

/** Read the central directory without decompressing any entry. */
export const inspectZip = async (
  bytes: Uint8Array,
  limits?: Partial<ZipReadLimits>,
): Promise<ReadonlyArray<ZipInspectEntry>> => {
  const resolved = limitsFrom(limits)
  const entries: Array<ZipInspectEntry> = []
  try {
    await unzipAsync(bytes, (file) => {
      entries.push({
        name: file.name,
        size: file.originalSize,
        compressedSize: file.size,
        compression: file.compression,
      })
      return false
    })
  } catch (cause) {
    return fileInputError(messageOf(cause))
  }

  if (entries.length > resolved.maxEntries) {
    return fileInputError(
      `The archive has ${entries.length} entries; this tool reads at most ${resolved.maxEntries}.`,
    )
  }
  let total = 0
  for (const entry of entries) {
    if (entry.size > resolved.maxEntryBytes) {
      return fileInputError(
        `${entry.name} expands to ${entry.size} bytes; the limit is ${resolved.maxEntryBytes} bytes per entry.`,
      )
    }
    total += entry.size
    if (total > resolved.maxTotalBytes) {
      return fileInputError(
        `The archive expands beyond the ${resolved.maxTotalBytes}-byte safety limit.`,
      )
    }
  }
  return entries
}

export interface ReadZipOptions {
  readonly limits?: Partial<ZipReadLimits>
  /** Only these entries are decompressed. */
  readonly include?: (entry: ZipInspectEntry) => boolean
}

/**
 * Read the selected entries of a ZIP, validating its expansion size first.
 * Names are kept exactly as the archive stores them; callers that write an
 * output archive pass them through `sanitizeZipPath`.
 */
export const readZipEntries = async (
  bytes: Uint8Array,
  options: ReadZipOptions = {},
): Promise<Record<string, Uint8Array<ArrayBuffer>>> => {
  let entries: ReadonlyArray<ZipInspectEntry>
  try {
    entries = await inspectZip(bytes, options.limits)
  } catch (cause) {
    return fileInputError(messageOf(cause))
  }
  const include = options.include ?? (() => true)
  const selected = new Set(entries.filter(include).map((entry) => entry.name))
  if (selected.size === 0) return {}

  let data: Record<string, Uint8Array>
  try {
    data = await unzipAsync(bytes, (file) => selected.has(file.name))
  } catch (cause) {
    return fileInputError(messageOf(cause))
  }

  const owned: Record<string, Uint8Array<ArrayBuffer>> = {}
  for (const [name, value] of Object.entries(data)) owned[name] = Uint8Array.from(value)
  return owned
}
