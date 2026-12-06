import { concatBytes } from "./bytes.ts"

/**
 * A small deterministic ZIP writer for the batch and favicon jobs.
 *
 * `@liteutils/tools` deliberately carries no archive dependency: the ZIP
 * container is a header, a central directory and raw deflate streams, and the
 * platform already supplies `CompressionStream("deflate-raw")`. When that
 * stream is unavailable the entry is stored instead, so the archive stays
 * valid in every browser that can run the rest of the tool.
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
