/**
 * JPEG/PNG metadata readers and the frozen strip pass.
 *
 * The parser is a copy of the legacy `signal.ts` EXIF/PNG scan. JPEG APP1
 * Exif blocks and PNG `eXIf`/text chunks are read; stripping removes exactly
 * the metadata chunks the old page removed without re-encoding pixels.
 */

import { concatBytes } from "./bytes.ts"
import { messageOf } from "./input.ts"

export interface GpsFields {
  readonly latitude?: number
  readonly longitude?: number
  readonly altitude?: number
  readonly timestamp?: string
}

export interface ExifFields {
  readonly make?: string
  readonly model?: string
  readonly dateTime?: string
  readonly capturedAt?: string
  readonly orientation?: number
  readonly width?: number
  readonly height?: number
  readonly gps?: GpsFields
}

export const ORIENTATION_LABELS: Readonly<Record<number, string>> = {
  1: "normal",
  2: "mirror horizontal",
  3: "rotate 180°",
  4: "mirror vertical",
  5: "mirror horizontal and rotate 270° clockwise",
  6: "rotate 90° clockwise",
  7: "mirror horizontal and rotate 90° clockwise",
  8: "rotate 270° clockwise",
}

interface TiffEntry {
  readonly tag: number
  readonly type: number
  readonly count: number
  readonly valueStart: number
}

const TYPE_SIZES: Readonly<Record<number, number>> = {
  1: 1,
  2: 1,
  3: 2,
  4: 4,
  5: 8,
  6: 1,
  7: 1,
  8: 2,
  9: 4,
  10: 8,
  11: 4,
  12: 8,
}

const exifAscii = (bytes: Uint8Array, start: number, length: number): string => {
  let end = start + length
  for (let index = start; index < end; index += 1) {
    if (bytes[index] === 0) {
      end = index
      break
    }
  }
  return new TextDecoder().decode(bytes.subarray(start, end)).trim()
}

export const parseTiff = (bytes: Uint8Array, tiffStart: number): ExifFields => {
  if (tiffStart + 8 > bytes.length) throw new Error("The EXIF header is truncated.")
  const order = String.fromCharCode(bytes[tiffStart] ?? 0, bytes[tiffStart + 1] ?? 0)
  if (order !== "II" && order !== "MM") throw new Error("The EXIF byte order is not valid.")
  const little = order === "II"
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const ensure = (offset: number, length: number): void => {
    if (offset < 0 || length < 0 || offset + length > bytes.length) {
      throw new Error("The EXIF block points outside the file.")
    }
  }
  const u16 = (offset: number): number => {
    ensure(offset, 2)
    return view.getUint16(offset, little)
  }
  const u32 = (offset: number): number => {
    ensure(offset, 4)
    return view.getUint32(offset, little)
  }
  const i32 = (offset: number): number => {
    ensure(offset, 4)
    return view.getInt32(offset, little)
  }
  const magic = u16(tiffStart + 2)
  if (magic !== 42) throw new Error("The EXIF TIFF header is not valid.")

  const readIfd = (relativeOffset: number): ReadonlyArray<TiffEntry> => {
    const ifdStart = tiffStart + relativeOffset
    const count = u16(ifdStart)
    if (count > 1024) throw new Error("The EXIF directory is unusually large.")
    ensure(ifdStart + 2, count * 12)
    const entries: Array<TiffEntry> = []
    for (let index = 0; index < count; index += 1) {
      const entry = ifdStart + 2 + index * 12
      const tag = u16(entry)
      const type = u16(entry + 2)
      const valueCount = u32(entry + 4)
      const size = TYPE_SIZES[type]
      if (size === undefined) continue
      const total = size * valueCount
      if (total > bytes.length || valueCount > 1_000_000) continue
      const valueStart = total <= 4 ? entry + 8 : tiffStart + u32(entry + 8)
      ensure(valueStart, total)
      entries.push({ tag, type, count: valueCount, valueStart })
    }
    return entries
  }

  const find = (entries: ReadonlyArray<TiffEntry>, tag: number): TiffEntry | undefined =>
    entries.find((entry) => entry.tag === tag)

  const asciiOf = (entries: ReadonlyArray<TiffEntry>, tag: number): string | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined || (entry.type !== 2 && entry.type !== 7)) return undefined
    const value = exifAscii(bytes, entry.valueStart, entry.count)
    return value.length === 0 ? undefined : value
  }

  const unsignedOf = (entries: ReadonlyArray<TiffEntry>, tag: number): number | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined) return undefined
    if (entry.type === 1 || entry.type === 7) return bytes[entry.valueStart]
    if (entry.type === 3) return view.getUint16(entry.valueStart, little)
    if (entry.type === 4) return view.getUint32(entry.valueStart, little)
    return undefined
  }

  const pointerOf = (entries: ReadonlyArray<TiffEntry>, tag: number): number | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined || entry.type !== 4) return undefined
    return view.getUint32(entry.valueStart, little)
  }

  const rationalsOf = (
    entries: ReadonlyArray<TiffEntry>,
    tag: number,
  ): ReadonlyArray<number> | undefined => {
    const entry = find(entries, tag)
    if (entry === undefined) return undefined
    const values: Array<number> = []
    if (entry.type === 5) {
      for (let index = 0; index < entry.count; index += 1) {
        const offset = entry.valueStart + index * 8
        const numerator = view.getUint32(offset, little)
        const denominator = view.getUint32(offset + 4, little)
        values.push(denominator === 0 ? 0 : numerator / denominator)
      }
      return values
    }
    if (entry.type === 10) {
      for (let index = 0; index < entry.count; index += 1) {
        const offset = entry.valueStart + index * 8
        const numerator = i32(offset)
        const denominator = i32(offset + 4)
        values.push(denominator === 0 ? 0 : numerator / denominator)
      }
      return values
    }
    if (entry.type === 3 || entry.type === 4) {
      for (let index = 0; index < entry.count; index += 1) {
        values.push(
          entry.type === 3
            ? view.getUint16(entry.valueStart + index * 2, little)
            : view.getUint32(entry.valueStart + index * 4, little),
        )
      }
      return values
    }
    return undefined
  }

  const ifd0Offset = u32(tiffStart + 4)
  const ifd0 = readIfd(ifd0Offset)

  const make = asciiOf(ifd0, 0x010f)
  const model = asciiOf(ifd0, 0x0110)
  const dateTime = asciiOf(ifd0, 0x0132)
  const orientation = unsignedOf(ifd0, 0x0112)
  const width = unsignedOf(ifd0, 0x0100)
  const height = unsignedOf(ifd0, 0x0101)

  let capturedAt: string | undefined
  let exifWidth: number | undefined
  let exifHeight: number | undefined
  const exifOffset = pointerOf(ifd0, 0x8769)
  if (exifOffset !== undefined) {
    const exifIfd = readIfd(exifOffset)
    capturedAt = asciiOf(exifIfd, 0x9003) ?? asciiOf(exifIfd, 0x9004)
    exifWidth = unsignedOf(exifIfd, 0xa002)
    exifHeight = unsignedOf(exifIfd, 0xa003)
  }

  let gps: GpsFields | undefined
  const gpsOffset = pointerOf(ifd0, 0x8825)
  if (gpsOffset !== undefined) {
    const gpsIfd = readIfd(gpsOffset)
    const latitudeRef = asciiOf(gpsIfd, 0x0001) ?? ""
    const longitudeRef = asciiOf(gpsIfd, 0x0003) ?? ""
    const latitudeParts = rationalsOf(gpsIfd, 0x0002)
    const longitudeParts = rationalsOf(gpsIfd, 0x0004)
    const toDecimal = (parts: ReadonlyArray<number> | undefined, ref: string): number | undefined => {
      if (parts === undefined || parts.length < 3) return undefined
      const degrees = parts[0] ?? 0
      const minutes = parts[1] ?? 0
      const seconds = parts[2] ?? 0
      let value = degrees + minutes / 60 + seconds / 3600
      if (ref.toUpperCase() === "S" || ref.toUpperCase() === "W") value = -value
      return Number.isFinite(value) ? Math.round(value * 1_000_000) / 1_000_000 : undefined
    }
    const latitude = toDecimal(latitudeParts, latitudeRef)
    const longitude = toDecimal(longitudeParts, longitudeRef)

    let altitude: number | undefined
    const altitudeParts = rationalsOf(gpsIfd, 0x0006)
    if (altitudeParts?.[0] !== undefined) {
      const altitudeRef = unsignedOf(gpsIfd, 0x0005) ?? 0
      altitude = Math.round((altitudeRef === 1 ? -altitudeParts[0] : altitudeParts[0]) * 100) / 100
    }

    let timestamp: string | undefined
    const dateStamp = asciiOf(gpsIfd, 0x001d)
    const timeParts = rationalsOf(gpsIfd, 0x0007)
    if (dateStamp !== undefined && timeParts !== undefined && timeParts.length >= 3) {
      const hour = String(Math.trunc(timeParts[0] ?? 0)).padStart(2, "0")
      const minute = String(Math.trunc(timeParts[1] ?? 0)).padStart(2, "0")
      const second = String(Math.trunc(timeParts[2] ?? 0)).padStart(2, "0")
      timestamp = `${dateStamp.replaceAll(":", "-")} ${hour}:${minute}:${second} UTC`
    }

    if (
      latitude !== undefined ||
      longitude !== undefined ||
      altitude !== undefined ||
      timestamp !== undefined
    ) {
      gps = {
        ...(latitude === undefined ? {} : { latitude }),
        ...(longitude === undefined ? {} : { longitude }),
        ...(altitude === undefined ? {} : { altitude }),
        ...(timestamp === undefined ? {} : { timestamp }),
      }
    }
  }

  const finalWidth = width ?? exifWidth
  const finalHeight = height ?? exifHeight

  return {
    ...(make === undefined ? {} : { make }),
    ...(model === undefined ? {} : { model }),
    ...(dateTime === undefined ? {} : { dateTime }),
    ...(capturedAt === undefined ? {} : { capturedAt }),
    ...(orientation === undefined ? {} : { orientation }),
    ...(finalWidth === undefined ? {} : { width: finalWidth }),
    ...(finalHeight === undefined ? {} : { height: finalHeight }),
    ...(gps === undefined ? {} : { gps }),
  }
}

export interface JpegScan {
  readonly width?: number
  readonly height?: number
  readonly tiffStart?: number
}

const JPEG_SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
])

export const scanJpeg = (bytes: Uint8Array): JpegScan => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("This is not a JPEG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width: number | undefined
  let height: number | undefined
  let tiffStart: number | undefined
  let offset = 2

  while (offset + 1 < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }
    let markerStart = offset
    while (markerStart < bytes.length && bytes[markerStart] === 0xff) markerStart += 1
    if (markerStart >= bytes.length) break
    const marker = bytes[markerStart] ?? 0
    offset = markerStart + 1

    if (marker === 0xda || marker === 0xd9) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    if (offset + 2 > bytes.length) break
    const length = view.getUint16(offset, false)
    if (length < 2 || offset + length > bytes.length) break
    const dataStart = offset + 2

    if (JPEG_SOF_MARKERS.has(marker) && length >= 7) {
      height = view.getUint16(dataStart + 1, false)
      width = view.getUint16(dataStart + 3, false)
    }

    if (
      marker === 0xe1 &&
      length >= 8 &&
      bytes[dataStart] === 0x45 &&
      bytes[dataStart + 1] === 0x78 &&
      bytes[dataStart + 2] === 0x69 &&
      bytes[dataStart + 3] === 0x66 &&
      bytes[dataStart + 4] === 0 &&
      bytes[dataStart + 5] === 0 &&
      tiffStart === undefined
    ) {
      tiffStart = dataStart + 6
    }

    offset += length
  }

  return {
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    ...(tiffStart === undefined ? {} : { tiffStart }),
  }
}

export interface PngScan {
  readonly width?: number
  readonly height?: number
  readonly text: Readonly<Record<string, string>>
  readonly tiffStart?: number
  readonly warnings: ReadonlyArray<string>
}

const findNull = (bytes: Uint8Array, start: number, end: number): number => {
  for (let index = start; index < end; index += 1) {
    if (bytes[index] === 0) return index
  }
  return -1
}

const toArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

const inflateBytes = async (data: Uint8Array): Promise<Uint8Array> => {
  if (typeof DecompressionStream === "undefined") {
    throw new Error("This browser cannot decompress the compressed PNG text.")
  }
  const stream = new Blob([toArrayBuffer(data)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

const pngTextValue = async (
  bytes: Uint8Array,
  type: string,
  start: number,
  end: number,
): Promise<{ readonly keyword: string; readonly value: string } | undefined> => {
  const firstNull = findNull(bytes, start, end)
  if (firstNull <= start) return undefined
  const keyword = new TextDecoder("iso-8859-1").decode(bytes.subarray(start, firstNull))
  if (type === "tEXt") {
    return {
      keyword,
      value: new TextDecoder("iso-8859-1").decode(bytes.subarray(firstNull + 1, end)),
    }
  }
  if (type === "zTXt") {
    if (firstNull + 2 > end) return undefined
    if (bytes[firstNull + 1] !== 0) throw new Error("Unsupported PNG text compression.")
    const plain = await inflateBytes(bytes.subarray(firstNull + 2, end))
    return { keyword, value: new TextDecoder("iso-8859-1").decode(plain) }
  }
  if (type === "iTXt") {
    if (firstNull + 3 > end) return undefined
    const compressed = bytes[firstNull + 1] === 1
    const languageEnd = findNull(bytes, firstNull + 3, end)
    if (languageEnd === -1) return undefined
    const translatedEnd = findNull(bytes, languageEnd + 1, end)
    if (translatedEnd === -1) return undefined
    const textBytes = bytes.subarray(translatedEnd + 1, end)
    const plain = compressed ? await inflateBytes(textBytes) : textBytes
    return { keyword, value: new TextDecoder().decode(plain) }
  }
  return undefined
}

export const scanPng = async (bytes: Uint8Array): Promise<PngScan> => {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (bytes.length < 8 || !signature.every((byte, index) => bytes[index] === byte)) {
    throw new Error("This is not a PNG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let width: number | undefined
  let height: number | undefined
  let tiffStart: number | undefined
  const text: Record<string, string> = {}
  const warnings: Array<string> = []
  let offset = 8

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false)
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    )
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (dataEnd + 4 > bytes.length) {
      warnings.push("The PNG ends before its last chunk.")
      break
    }
    if (type === "IHDR" && length >= 8) {
      width = view.getUint32(dataStart, false)
      height = view.getUint32(dataStart + 4, false)
    } else if (type === "eXIf" && tiffStart === undefined) {
      tiffStart = dataStart
    } else if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      try {
        const chunk = await pngTextValue(bytes, type, dataStart, dataEnd)
        if (chunk !== undefined) {
          const previous = text[chunk.keyword]
          text[chunk.keyword] =
            previous === undefined ? chunk.value : `${previous}\n${chunk.value}`
        }
      } catch (cause) {
        warnings.push(`PNG ${type} chunk could not be read: ${messageOf(cause)}`)
      }
    }
    offset = dataEnd + 4
    if (type === "IEND") break
  }

  return {
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    text,
    ...(tiffStart === undefined ? {} : { tiffStart }),
    warnings,
  }
}

export interface ImageMetadataReport {
  readonly format: "JPEG" | "PNG"
  readonly width?: number
  readonly height?: number
  readonly exif: ExifFields
  readonly pngText?: Readonly<Record<string, string>>
  readonly warnings: ReadonlyArray<string>
}

export const inspectImageMetadata = async (bytes: Uint8Array): Promise<ImageMetadataReport> => {
  const warnings: Array<string> = []
  const isJpeg = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71
  if (!isJpeg && !isPng) {
    throw new Error(
      "Choose a JPEG or PNG image. Other formats do not carry EXIF in a readable container.",
    )
  }

  let exif: ExifFields = {}
  let width: number | undefined
  let height: number | undefined
  let pngText: Readonly<Record<string, string>> | undefined
  let format: "JPEG" | "PNG"

  if (isJpeg) {
    format = "JPEG"
    const scan = scanJpeg(bytes)
    width = scan.width
    height = scan.height
    if (scan.tiffStart !== undefined) {
      try {
        exif = parseTiff(bytes, scan.tiffStart)
      } catch (cause) {
        warnings.push(`EXIF could not be read: ${messageOf(cause)}`)
      }
    } else {
      warnings.push("No EXIF block was found in this JPEG.")
    }
  } else {
    format = "PNG"
    const scan = await scanPng(bytes)
    width = scan.width
    height = scan.height
    pngText = scan.text
    warnings.push(...scan.warnings)
    if (scan.tiffStart !== undefined) {
      try {
        exif = parseTiff(bytes, scan.tiffStart)
      } catch (cause) {
        warnings.push(`eXIf chunk could not be read: ${messageOf(cause)}`)
      }
    } else if (Object.keys(scan.text).length === 0) {
      warnings.push("No PNG text or eXIf metadata was found.")
    }
  }

  return {
    format,
    ...((width ?? exif.width) === undefined ? {} : { width: width ?? exif.width }),
    ...((height ?? exif.height) === undefined ? {} : { height: height ?? exif.height }),
    exif,
    ...(pngText === undefined ? {} : { pngText }),
    warnings,
  }
}

export interface StripCounts {
  readonly app1: number
  readonly app2: number
  readonly com: number
  readonly text: number
  readonly exif: number
}

const emptyCounts = (): StripCounts => ({ app1: 0, app2: 0, com: 0, text: 0, exif: 0 })

const stripJpeg = (bytes: Uint8Array): { readonly bytes: Uint8Array; readonly counts: StripCounts } => {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    throw new Error("This is not a JPEG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const parts: Array<Uint8Array> = [bytes.subarray(0, 2)]
  const counts = { ...emptyCounts() }
  let offset = 2

  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      throw new Error("This JPEG has an unexpected marker structure.")
    }
    const markerStart = offset
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1
    if (offset >= bytes.length) {
      parts.push(bytes.subarray(markerStart))
      break
    }
    const marker = bytes[offset] ?? 0
    offset += 1

    if (marker === 0xda || marker === 0xd9) {
      parts.push(bytes.subarray(markerStart))
      break
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(bytes.subarray(markerStart, offset))
      continue
    }
    if (offset + 2 > bytes.length) {
      throw new Error("This JPEG ends inside a marker.")
    }
    const length = view.getUint16(offset, false)
    if (length < 2 || offset + length > bytes.length) {
      throw new Error("This JPEG has a damaged marker length.")
    }
    const end = offset + length
    if (marker === 0xe1) {
      counts.app1 += 1
    } else if (marker === 0xe2) {
      counts.app2 += 1
    } else if (marker === 0xfe) {
      counts.com += 1
    } else {
      parts.push(bytes.subarray(markerStart, end))
    }
    offset = end
  }

  return { bytes: concatBytes(...parts), counts }
}

const stripPng = (bytes: Uint8Array): { readonly bytes: Uint8Array; readonly counts: StripCounts } => {
  const signature = [137, 80, 78, 71, 13, 10, 26, 10]
  if (bytes.length < 8 || !signature.every((byte, index) => bytes[index] === byte)) {
    throw new Error("This is not a PNG file.")
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const parts: Array<Uint8Array> = [bytes.subarray(0, 8)]
  const counts = { ...emptyCounts() }
  let offset = 8

  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset, false)
    const type = String.fromCharCode(
      bytes[offset + 4] ?? 0,
      bytes[offset + 5] ?? 0,
      bytes[offset + 6] ?? 0,
      bytes[offset + 7] ?? 0,
    )
    const end = offset + 12 + length
    if (end > bytes.length) throw new Error("This PNG ends inside a chunk.")
    if (type === "tEXt" || type === "zTXt" || type === "iTXt") {
      counts.text += 1
    } else if (type === "eXIf") {
      counts.exif += 1
    } else {
      parts.push(bytes.subarray(offset, end))
    }
    offset = end
    if (type === "IEND") break
  }
  if (offset < bytes.length) parts.push(bytes.subarray(offset))

  return { bytes: concatBytes(...parts), counts }
}

export const stripImageMetadata = (
  bytes: Uint8Array,
): { readonly bytes: Uint8Array; readonly counts: StripCounts; readonly format: "JPEG" | "PNG" } => {
  const isJpeg = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8
  const isPng =
    bytes.length >= 8 &&
    bytes[0] === 137 &&
    bytes[1] === 80 &&
    bytes[2] === 78 &&
    bytes[3] === 71
  if (!isJpeg && !isPng) {
    throw new Error("Choose a JPEG or PNG image. Other containers are not handled by this tool.")
  }
  if (isJpeg) {
    const result = stripJpeg(bytes)
    return { ...result, format: "JPEG" }
  }
  const result = stripPng(bytes)
  return { ...result, format: "PNG" }
}

/** `photo.jpg` → `photo-clean.jpg`; `photo` → `photo-clean`. */
export const cleanedImageName = (name: string): string => {
  const dot = name.lastIndexOf(".")
  return dot <= 0 ? `${name}-clean` : `${name.slice(0, dot)}-clean${name.slice(dot)}`
}
