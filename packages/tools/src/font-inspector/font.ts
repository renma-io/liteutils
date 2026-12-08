export interface FontMetadata {
  readonly family?: string
  readonly subfamily?: string
  readonly fullName?: string
  readonly postScriptName?: string
  readonly unitsPerEm?: number
  readonly glyphs?: number
  readonly weightClass?: number
  readonly widthClass?: number
  readonly ascender?: number
  readonly descender?: number
  readonly lineGap?: number
  readonly flavor: "sfnt" | "woff" | "woff2" | "unknown"
}

interface TableRecord {
  readonly tag: string
  readonly offset: number
  readonly length: number
}

const tagAt = (bytes: Uint8Array, offset: number): string =>
  String.fromCharCode(
    bytes[offset] ?? 0,
    bytes[offset + 1] ?? 0,
    bytes[offset + 2] ?? 0,
    bytes[offset + 3] ?? 0,
  )

const u16 = (bytes: Uint8Array, offset: number): number =>
  ((bytes[offset] ?? 0) << 8) | (bytes[offset + 1] ?? 0)

const i16 = (bytes: Uint8Array, offset: number): number => {
  const value = u16(bytes, offset)
  return value >= 0x8000 ? value - 0x10000 : value
}

const u32 = (bytes: Uint8Array, offset: number): number =>
  (((bytes[offset] ?? 0) << 24) |
    ((bytes[offset + 1] ?? 0) << 16) |
    ((bytes[offset + 2] ?? 0) << 8) |
    (bytes[offset + 3] ?? 0)) >>>
  0

const tablesForSfnt = (bytes: Uint8Array): ReadonlyArray<TableRecord> => {
  const count = u16(bytes, 4)
  const records: Array<TableRecord> = []
  for (let index = 0; index < count; index += 1) {
    const offset = 12 + index * 16
    if (offset + 16 > bytes.length) break
    records.push({
      tag: tagAt(bytes, offset),
      offset: u32(bytes, offset + 8),
      length: u32(bytes, offset + 12),
    })
  }
  return records
}

const tablesForWoff = (bytes: Uint8Array): ReadonlyArray<TableRecord> => {
  const count = u16(bytes, 12)
  const records: Array<TableRecord> = []
  for (let index = 0; index < count; index += 1) {
    const offset = 44 + index * 20
    if (offset + 20 > bytes.length) break
    const compressed = u32(bytes, offset + 8)
    const original = u32(bytes, offset + 12)
    if (compressed !== original) continue
    records.push({ tag: tagAt(bytes, offset), offset: u32(bytes, offset + 4), length: original })
  }
  return records
}

const decodeName = (
  bytes: Uint8Array,
  platform: number,
  offset: number,
  length: number,
): string => {
  if (platform === 3 || platform === 0) {
    let value = ""
    for (let index = 0; index + 1 < length; index += 2) {
      value += String.fromCharCode(u16(bytes, offset + index))
    }
    return value.replaceAll("\u0000", "").trim()
  }
  let value = ""
  for (let index = 0; index < length; index += 1) {
    value += String.fromCharCode(bytes[offset + index] ?? 0)
  }
  return value.replaceAll("\u0000", "").trim()
}

const namesFor = (
  bytes: Uint8Array,
  record: TableRecord | undefined,
): Readonly<Record<number, string>> => {
  if (record === undefined) return {}
  const start = record.offset
  const count = u16(bytes, start + 2)
  const stringOffset = u16(bytes, start + 4)
  const found: Record<number, string> = {}
  for (let index = 0; index < count; index += 1) {
    const entry = start + 6 + index * 12
    if (entry + 12 > bytes.length) break
    const platform = u16(bytes, entry)
    const nameId = u16(bytes, entry + 6)
    const length = u16(bytes, entry + 8)
    const offset = u16(bytes, entry + 10)
    const value = decodeName(bytes, platform, start + stringOffset + offset, length)
    if (value.length > 0 && found[nameId] === undefined) found[nameId] = value
  }
  return found
}

/**
 * Reads the few OpenType tables that answer "what font is this": names, units
 * per em, glyph count and horizontal metrics. WOFF2 recompresses its tables,
 * so its metadata stays limited to the family FontFace reports; the preview
 * itself still renders.
 */
export const parseFontMetadata = (bytes: Uint8Array): FontMetadata => {
  const magic = tagAt(bytes, 0)
  let flavor: FontMetadata["flavor"] = "unknown"
  let tables: ReadonlyArray<TableRecord> = []
  if (magic === "wOF2") {
    flavor = "woff2"
  } else if (magic === "wOFF") {
    flavor = "woff"
    tables = tablesForWoff(bytes)
  } else if (
    bytes.length >= 12 &&
    (magic === "OTTO" || tagAt(bytes, 0).startsWith("\u0000\u0001\u0000\u0000"))
  ) {
    flavor = "sfnt"
    tables = tablesForSfnt(bytes)
  } else if (bytes.length >= 12 && (magic === "true" || magic === "typ1")) {
    flavor = "sfnt"
    tables = tablesForSfnt(bytes)
  }
  const byTag = new Map(tables.map((table) => [table.tag, table]))
  const names = namesFor(bytes, byTag.get("name"))
  const head = byTag.get("head")
  const maxp = byTag.get("maxp")
  const hhea = byTag.get("hhea")
  const os2 = byTag.get("OS/2")
  const metadata: { -readonly [K in keyof FontMetadata]: FontMetadata[K] } = { flavor }
  if (names[1] !== undefined) metadata.family = names[1]
  if (names[2] !== undefined) metadata.subfamily = names[2]
  if (names[4] !== undefined) metadata.fullName = names[4]
  if (names[6] !== undefined) metadata.postScriptName = names[6]
  if (head !== undefined && head.offset + 20 <= bytes.length) {
    metadata.unitsPerEm = u16(bytes, head.offset + 18)
  }
  if (maxp !== undefined && maxp.offset + 6 <= bytes.length) {
    metadata.glyphs = u16(bytes, maxp.offset + 4)
  }
  if (hhea !== undefined && hhea.offset + 10 <= bytes.length) {
    metadata.ascender = i16(bytes, hhea.offset + 4)
    metadata.descender = i16(bytes, hhea.offset + 6)
    metadata.lineGap = i16(bytes, hhea.offset + 8)
  }
  if (os2 !== undefined && os2.offset + 8 <= bytes.length) {
    metadata.weightClass = u16(bytes, os2.offset + 4)
    metadata.widthClass = u16(bytes, os2.offset + 6)
  }
  return metadata
}

export const isFontFile = (file: File): boolean => {
  const name = file.name.toLowerCase()
  const mime = file.type.toLowerCase()
  return (
    mime.startsWith("font/") ||
    mime === "application/font-woff" ||
    mime === "application/x-font-ttf" ||
    mime === "application/x-font-opentype" ||
    [".ttf", ".otf", ".woff", ".woff2"].some((extension) => name.endsWith(extension))
  )
}

export const fontFamilyName = (metadata: FontMetadata, fallback: string): string =>
  metadata.family ?? metadata.fullName ?? metadata.postScriptName ?? fallback
