import { PDFArray, PDFDict, PDFName, PDFStream } from "pdf-lib"
import type { PDFObject } from "pdf-lib"
import {
  arrayOf,
  lookupDict,
  lookupNumber,
  nameTextOf,
  numberOf,
  pdfStreamBytes,
} from "../_shared/pdfAnalysis.ts"
import { concatBytes } from "../_shared/bytes.ts"

const STANDARD_SPACES: ReadonlySet<string> = new Set([
  "CalGray",
  "CalRGB",
  "DeviceCMYK",
  "DeviceGray",
  "DeviceN",
  "DeviceRGB",
  "ICCBased",
  "Indexed",
  "Lab",
  "Pattern",
  "Separation",
])

const spaceName = (value: PDFObject | undefined): string | undefined => {
  const name = nameTextOf(value)
  return name === undefined ? undefined : name
}

/**
 * Resolve a `/ColorSpace` entry, including page-local aliases and the two
 * families whose parameters matter to a reader (ICCBased and Indexed).
 */
export const colorSpaceLabel = (
  value: PDFObject | undefined,
  resources: PDFDict | undefined,
  depth = 0,
): string => {
  if (depth > 8 || value === undefined) return "Unknown"
  if (value instanceof PDFName) {
    const name = value.decodeText()
    if (STANDARD_SPACES.has(name)) return name
    const spaces = resources === undefined ? undefined : lookupDict(resources, "ColorSpace")
    const alias = spaces?.lookup(PDFName.of(name))
    if (alias !== undefined && alias !== value) return colorSpaceLabel(alias, resources, depth + 1)
    return name
  }
  if (value instanceof PDFArray) {
    const family = spaceName(value.lookup(0)) ?? "Array"
    if (family === "ICCBased") {
      const stream = value.lookupMaybe(1, PDFStream)
      const components = stream === undefined ? undefined : lookupNumber(stream.dict, "N")
      return `ICCBased (${components ?? "?"} components)`
    }
    if (family === "Indexed") {
      const base = colorSpaceLabel(value.lookup(1), resources, depth + 1)
      const high = numberOf(value.lookup(2))
      return `Indexed (${base}, ${high === undefined ? "?" : high + 1} entries)`
    }
    if (family === "Separation") {
      return `Separation (${spaceName(value.lookup(1)) ?? "?"})`
    }
    if (family === "DeviceN") {
      const names = arrayOf(value.lookup(1))
      return `DeviceN (${names?.size() ?? 0} colorants)`
    }
    return family
  }
  return "Unknown"
}

/** The `/Filter` chain as one readable label, without decoding the image. */
export const filterLabel = (dict: PDFDict): string => {
  const filter = dict.lookup(PDFName.of("Filter"))
  if (filter instanceof PDFName) return filter.decodeText()
  if (filter instanceof PDFArray) {
    const names: string[] = []
    for (let index = 0; index < filter.size(); index += 1) {
      const name = nameTextOf(filter.lookup(index))
      if (name !== undefined) names.push(name)
    }
    return names.join(" + ")
  }
  return "None"
}

/** Concatenate and decode a page's content streams; malformed streams bubble. */
export const pageContentBytes = (contents: PDFStream | PDFArray | undefined): Uint8Array => {
  if (contents === undefined) return new Uint8Array()
  if (contents instanceof PDFStream) return pdfStreamBytes(contents)
  const parts: Array<Uint8Array> = []
  for (let index = 0; index < contents.size(); index += 1) {
    const stream = contents.lookupMaybe(index, PDFStream)
    if (stream !== undefined) parts.push(pdfStreamBytes(stream), new Uint8Array([10]))
  }
  return concatBytes(...parts)
}

export interface ColorUsage {
  readonly fill: ReadonlyMap<string, number>
  readonly stroke: ReadonlyMap<string, number>
}

const isWhite = (byte: number): boolean =>
  byte === 0x00 ||
  byte === 0x09 ||
  byte === 0x0a ||
  byte === 0x0c ||
  byte === 0x0d ||
  byte === 0x20

const isDelimiter = (byte: number): boolean =>
  byte === 0x28 ||
  byte === 0x29 ||
  byte === 0x3c ||
  byte === 0x3e ||
  byte === 0x5b ||
  byte === 0x5d ||
  byte === 0x7b ||
  byte === 0x7d ||
  byte === 0x2f ||
  byte === 0x25

const hexValue = (byte: number): number => {
  if (byte >= 0x30 && byte <= 0x39) return byte - 0x30
  if (byte >= 0x41 && byte <= 0x46) return byte - 0x37
  if (byte >= 0x61 && byte <= 0x66) return byte - 0x57
  return -1
}

const readName = (bytes: Uint8Array, start: number): { readonly name: string; readonly end: number } => {
  let index = start
  let name = ""
  while (index < bytes.byteLength) {
    const byte = bytes[index] ?? 0
    if (isWhite(byte) || isDelimiter(byte)) break
    if (byte === 0x23 && index + 2 < bytes.byteLength) {
      const high = hexValue(bytes[index + 1] ?? 0)
      const low = hexValue(bytes[index + 2] ?? 0)
      if (high >= 0 && low >= 0) {
        name += String.fromCharCode(high * 16 + low)
        index += 3
        continue
      }
    }
    name += String.fromCharCode(byte)
    index += 1
  }
  return { name, end: index }
}

const skipString = (bytes: Uint8Array, start: number): number => {
  let index = start + 1
  let depth = 1
  while (index < bytes.byteLength) {
    const byte = bytes[index] ?? 0
    if (byte === 0x5c) {
      index += 2
      continue
    }
    if (byte === 0x28) depth += 1
    else if (byte === 0x29) {
      depth -= 1
      if (depth === 0) return index + 1
    }
    index += 1
  }
  return index
}

const skipHexString = (bytes: Uint8Array, start: number): number => {
  let index = start + 1
  while (index < bytes.byteLength) {
    if (bytes[index] === 0x3e) return index + 1
    index += 1
  }
  return index
}

const skipInlineImage = (bytes: Uint8Array, start: number): number => {
  let index = start
  while (index + 1 < bytes.byteLength) {
    if (
      bytes[index] === 0x49 &&
      bytes[index + 1] === 0x44 &&
      (index === 0 || isWhite(bytes[index - 1] ?? 0)) &&
      (index + 2 >= bytes.byteLength || isWhite(bytes[index + 2] ?? 0))
    ) {
      index += 2
      break
    }
    index += 1
  }
  while (index + 1 < bytes.byteLength) {
    const before = index === 0 ? 0x20 : (bytes[index - 1] ?? 0)
    if (
      bytes[index] === 0x45 &&
      bytes[index + 1] === 0x49 &&
      isWhite(before) &&
      (index + 2 >= bytes.byteLength || isWhite(bytes[index + 2] ?? 0))
    ) {
      return index + 2
    }
    index += 1
  }
  return index
}

type Operand = { readonly kind: "name"; readonly value: string } | { readonly kind: "other" }

const isNumberToken = (token: string): boolean =>
  /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/u.test(token)

const countIn = (map: Map<string, number>, space: string): void => {
  map.set(space, (map.get(space) ?? 0) + 1)
}

/**
 * Count explicit colour operators per colour space. The initial spaces are
 * DeviceGray, `q`/`Q` restore the saved pair, and `cs`/`CS` aliases are
 * resolved through the page resources. Inline image data is skipped so its
 * bytes cannot look like operators.
 */
export const contentColorUsage = (
  bytes: Uint8Array,
  resolveSpace: (name: string) => string,
): ColorUsage => {
  const fill = new Map<string, number>()
  const stroke = new Map<string, number>()
  const saved: Array<{ readonly fill: string; readonly stroke: string }> = []
  let fillSpace = "DeviceGray"
  let strokeSpace = "DeviceGray"
  let operands: Array<Operand> = []
  let index = 0

  while (index < bytes.byteLength) {
    const byte = bytes[index] ?? 0
    if (isWhite(byte)) {
      index += 1
      continue
    }
    if (byte === 0x25) {
      while (index < bytes.byteLength && bytes[index] !== 0x0a && bytes[index] !== 0x0d) {
        index += 1
      }
      continue
    }
    if (byte === 0x28) {
      index = skipString(bytes, index)
      operands.push({ kind: "other" })
      continue
    }
    if (byte === 0x3c) {
      const next = bytes[index + 1] ?? 0
      if (next === 0x3c) {
        operands.push({ kind: "other" })
        index += 2
      } else {
        index = skipHexString(bytes, index)
        operands.push({ kind: "other" })
      }
      continue
    }
    if (byte === 0x3e || byte === 0x5d || byte === 0x7b || byte === 0x7d) {
      index += 1
      continue
    }
    if (byte === 0x5b) {
      operands.push({ kind: "other" })
      index += 1
      continue
    }
    if (byte === 0x2f) {
      const name = readName(bytes, index + 1)
      operands.push({ kind: "name", value: name.name })
      index = name.end
      continue
    }

    let end = index
    while (end < bytes.byteLength) {
      const current = bytes[end] ?? 0
      if (isWhite(current) || isDelimiter(current)) break
      end += 1
    }
    if (end === index) {
      index += 1
      continue
    }
    const word = String.fromCharCode(...bytes.subarray(index, end))
    index = end
    if (word === "BI") {
      index = skipInlineImage(bytes, index)
      operands = []
      continue
    }
    if (isNumberToken(word) || word === "true" || word === "false" || word === "null") {
      operands.push({ kind: "other" })
      continue
    }

    if (word === "q") {
      saved.push({ fill: fillSpace, stroke: strokeSpace })
    } else if (word === "Q") {
      const previous = saved.pop()
      if (previous !== undefined) {
        fillSpace = previous.fill
        strokeSpace = previous.stroke
      }
    } else if (word === "g" || word === "rg" || word === "k") {
      fillSpace =
        word === "g" ? "DeviceGray" : word === "rg" ? "DeviceRGB" : "DeviceCMYK"
      countIn(fill, fillSpace)
    } else if (word === "G" || word === "RG" || word === "K") {
      strokeSpace =
        word === "G" ? "DeviceGray" : word === "RG" ? "DeviceRGB" : "DeviceCMYK"
      countIn(stroke, strokeSpace)
    } else if (word === "cs") {
      const name = operands.at(-1)
      if (name?.kind === "name") fillSpace = resolveSpace(name.value)
    } else if (word === "CS") {
      const name = operands.at(-1)
      if (name?.kind === "name") strokeSpace = resolveSpace(name.value)
    } else if (word === "sc" || word === "scn") {
      countIn(fill, fillSpace)
    } else if (word === "SC" || word === "SCN") {
      countIn(stroke, strokeSpace)
    }
    operands = []
  }

  return { fill, stroke }
}
