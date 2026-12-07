import {
  PDFArray,
  PDFBool,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  decodePDFRawStream,
} from "pdf-lib"
import type { PDFDocument, PDFObject } from "pdf-lib"

/**
 * Read-only PDF primitives shared by the structure inspectors and the
 * attachment extractor.
 *
 * `pdf-lib` is a writer first: only the public high-level API is documented.
 * These helpers wrap the low-level objects that the library still exposes so a
 * worker job can walk the catalog, name trees, page resources and embedded
 * streams without Node or DOM APIs.
 */

export const dictOf = (value: PDFObject | undefined): PDFDict | undefined =>
  value instanceof PDFDict ? value : undefined

export const arrayOf = (value: PDFObject | undefined): PDFArray | undefined =>
  value instanceof PDFArray ? value : undefined

export const numberOf = (value: PDFObject | undefined): number | undefined =>
  value instanceof PDFNumber ? value.asNumber() : undefined

export const booleanOf = (value: PDFObject | undefined): boolean | undefined =>
  value instanceof PDFBool ? value.asBoolean() : undefined

export const nameTextOf = (value: PDFObject | undefined): string | undefined =>
  value instanceof PDFName ? value.decodeText() : undefined

export const stringTextOf = (value: PDFObject | undefined): string | undefined => {
  if (value instanceof PDFString || value instanceof PDFHexString) return value.decodeText()
  return undefined
}

export const streamOf = (value: PDFObject | undefined): PDFStream | undefined =>
  value instanceof PDFStream ? value : undefined

/**
 * `lookupMaybe` still throws `UnexpectedObjectTypeError` when a key exists with
 * the wrong type. Read-only analysis treats that exactly like a missing key so
 * one malformed entry cannot hide the rest of the document.
 */
const maybe = <T>(read: () => T | undefined): T | undefined => {
  try {
    return read()
  } catch {
    return undefined
  }
}

export const lookupDict = (dict: PDFDict, key: string): PDFDict | undefined =>
  maybe(() => dict.lookupMaybe(PDFName.of(key), PDFDict))

export const lookupArray = (dict: PDFDict, key: string): PDFArray | undefined =>
  maybe(() => dict.lookupMaybe(PDFName.of(key), PDFArray))

export const lookupStream = (dict: PDFDict, key: string): PDFStream | undefined =>
  maybe(() => dict.lookupMaybe(PDFName.of(key), PDFStream))

export const lookupName = (dict: PDFDict, key: string): string | undefined =>
  nameTextOf(maybe(() => dict.lookupMaybe(PDFName.of(key), PDFName)))

export const lookupNumber = (dict: PDFDict, key: string): number | undefined =>
  numberOf(maybe(() => dict.lookupMaybe(PDFName.of(key), PDFNumber)))

export const lookupBoolean = (dict: PDFDict, key: string): boolean | undefined =>
  booleanOf(maybe(() => dict.lookupMaybe(PDFName.of(key), PDFBool)))

export const lookupString = (dict: PDFDict, key: string): string | undefined =>
  stringTextOf(maybe(() => dict.lookupMaybe(PDFName.of(key), PDFString, PDFHexString)))

/**
 * Decode every supported filter chain. `PDFRawStream` is what the parser
 * produces for indirect streams; streams created in memory already expose
 * decoded bytes through `getContents()`.
 */
export const pdfStreamBytes = (stream: PDFStream): Uint8Array => {
  if (stream instanceof PDFRawStream) {
    return Uint8Array.from(decodePDFRawStream(stream).decode())
  }
  return Uint8Array.from(stream.getContents())
}

const ASCII_WINDOW = 2048

const asciiHead = (bytes: Uint8Array): string => {
  const end = Math.min(bytes.byteLength, ASCII_WINDOW)
  let text = ""
  for (let index = 0; index < end; index += 1) {
    text += String.fromCharCode(bytes[index] ?? 0)
  }
  return text
}

/** The version in the `%PDF-1.x` header, even when the file starts with junk. */
export const pdfHeaderVersion = (bytes: Uint8Array): string | undefined => {
  const match = /%PDF-(\d+\.\d+)/u.exec(asciiHead(bytes))
  return match?.[1]
}

/** The header flag most writers set for a fast web view. */
export const pdfIsLinearized = (bytes: Uint8Array): boolean =>
  /\/Linearized\b/u.test(asciiHead(bytes))

/** Compare dotted versions without trusting a fixed number of components. */
export const pdfVersionAtLeast = (candidate: string, baseline: string): boolean => {
  const left = candidate.split(".").map((part) => Number.parseInt(part, 10) || 0)
  const right = baseline.split(".").map((part) => Number.parseInt(part, 10) || 0)
  const length = Math.max(left.length, right.length)
  for (let index = 0; index < length; index += 1) {
    const a = left[index] ?? 0
    const b = right[index] ?? 0
    if (a !== b) return a > b
  }
  return true
}

export const pdfEffectiveVersion = (
  header: string | undefined,
  catalog: string | undefined,
): string | undefined => {
  if (header === undefined) return catalog
  if (catalog === undefined) return header
  return pdfVersionAtLeast(catalog, header) ? catalog : header
}

export interface PdfNameTreeEntry {
  readonly key: string | undefined
  readonly value: PDFObject
}

/**
 * Flatten a PDF name tree. Both the common flat `/Names` array and nested
 * `/Kids` nodes are supported, references are resolved, and a malformed cycle
 * is cut off by a depth limit and a visited-reference set.
 */
export const pdfNameTreeEntries = (root: PDFDict): ReadonlyArray<PdfNameTreeEntry> => {
  const entries: Array<PdfNameTreeEntry> = []
  const seen = new Set<string>()

  const walk = (node: PDFDict, depth: number): void => {
    if (depth > 64) return
    const names = lookupArray(node, "Names")
    if (names !== undefined) {
      for (let index = 0; index + 1 < names.size(); index += 2) {
        const key = stringTextOf(names.get(index))
        const value = names.get(index + 1)
        entries.push({ key, value })
      }
    }
    const kids = lookupArray(node, "Kids")
    if (kids === undefined) return
    for (let index = 0; index < kids.size(); index += 1) {
      const raw = kids.get(index)
      if (raw instanceof PDFRef) {
        const id = raw.toString()
        if (seen.has(id)) continue
        seen.add(id)
      }
      const kid = maybe(() => kids.lookupMaybe(index, PDFDict))
      if (kid !== undefined) walk(kid, depth + 1)
    }
  }

  walk(root, 0)
  return entries
}

export interface PdfEmbeddedFile {
  /** `/UF` first, then `/F`, then the name-tree key. */
  readonly name: string
  readonly mimeType: string | undefined
  readonly description: string | undefined
  readonly declaredSize: number | undefined
  readonly stream: PDFStream
}

export interface PdfEmbeddedFileScan {
  readonly files: ReadonlyArray<PdfEmbeddedFile>
  readonly issues: ReadonlyArray<string>
}

const UF_NAME = PDFName.of("UF")
const F_NAME = PDFName.of("F")

const fileSpecOf = (
  document: PDFDocument,
  value: PDFObject,
): PDFDict | undefined => {
  if (value instanceof PDFDict) return value
  if (value instanceof PDFRef) {
    try {
      return document.context.lookup(value, PDFDict)
    } catch {
      return undefined
    }
  }
  return undefined
}

/**
 * Read the catalog's `/Names /EmbeddedFiles` tree. One malformed file
 * specification becomes an issue and does not hide the other attachments.
 */
export const pdfEmbeddedFiles = (document: PDFDocument): PdfEmbeddedFileScan => {
  const files: Array<PdfEmbeddedFile> = []
  const issues: Array<string> = []
  const names = lookupDict(document.catalog, "Names")
  if (names === undefined) return { files, issues }
  const embedded = lookupDict(names, "EmbeddedFiles")
  if (embedded === undefined) return { files, issues }

  for (const entry of pdfNameTreeEntries(embedded)) {
    const spec = fileSpecOf(document, entry.value)
    if (spec === undefined) {
      issues.push(
        `“${entry.key ?? "attachment"}” has no readable file specification and was skipped.`,
      )
      continue
    }
    const ef = lookupDict(spec, "EF")
    const stream =
      ef === undefined ? undefined : (lookupStream(ef, "UF") ?? lookupStream(ef, "F"))
    if (stream === undefined) {
      const label = stringTextOf(spec.get(UF_NAME)) ?? stringTextOf(spec.get(F_NAME)) ?? entry.key
      issues.push(`“${label ?? "attachment"}” has no embedded file stream and was skipped.`)
      continue
    }
    const name =
      stringTextOf(spec.get(UF_NAME)) ??
      stringTextOf(spec.get(F_NAME)) ??
      entry.key ??
      "attachment"
    const params = lookupDict(stream.dict, "Params")
    const declaredSize = params === undefined ? undefined : lookupNumber(params, "Size")
    files.push({
      name: name.trim().length > 0 ? name : "attachment",
      mimeType: lookupName(stream.dict, "Subtype"),
      description: stringTextOf(spec.get(PDFName.of("Desc"))),
      declaredSize,
      stream,
    })
  }
  return { files, issues }
}

const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  avif: "image/avif",
  bin: "application/octet-stream",
  csv: "text/csv",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  gif: "image/gif",
  gz: "application/gzip",
  htm: "text/html",
  html: "text/html",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  js: "text/javascript",
  json: "application/json",
  md: "text/markdown",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  pdf: "application/pdf",
  png: "image/png",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  svg: "image/svg+xml",
  tif: "image/tiff",
  tiff: "image/tiff",
  txt: "text/plain",
  wav: "audio/wav",
  webp: "image/webp",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  xml: "application/xml",
  zip: "application/zip",
}

export const extensionOfName = (name: string): string => {
  const slash = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"))
  const dot = name.lastIndexOf(".")
  return dot > slash + 1 ? name.slice(dot + 1).toLowerCase() : ""
}

export const pdfInferredMimeType = (name: string): string => {
  const extension = extensionOfName(name)
  return MIME_BY_EXTENSION[extension] ?? "application/octet-stream"
}

export const pdfMimeTypeFor = (
  declared: string | undefined,
  name: string,
): string => {
  const cleaned = declared?.trim() ?? ""
  if (cleaned.length > 0 && cleaned.includes("/")) return cleaned
  return pdfInferredMimeType(name)
}

const EXTENSION_BY_MIME: Readonly<Record<string, string>> = {
  "application/json": ".json",
  "application/octet-stream": ".bin",
  "application/pdf": ".pdf",
  "application/zip": ".zip",
  "image/gif": ".gif",
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/svg+xml": ".svg",
  "image/tiff": ".tif",
  "image/webp": ".webp",
  "text/csv": ".csv",
  "text/html": ".html",
  "text/markdown": ".md",
  "text/plain": ".txt",
}

export const pdfExtensionForMime = (mime: string): string =>
  EXTENSION_BY_MIME[mime.trim().toLowerCase()] ?? ""
