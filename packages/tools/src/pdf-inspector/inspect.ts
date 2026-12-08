import { PDFArray, PDFRef, PDFStream } from "pdf-lib"
import type { PDFDocument } from "pdf-lib"
import {
  lookupArray,
  lookupBoolean,
  lookupDict,
  lookupName,
  lookupStream,
  lookupString,
  pdfEffectiveVersion,
  pdfEmbeddedFiles,
  pdfHeaderVersion,
  pdfIsLinearized,
  pdfStreamBytes,
} from "../_shared/pdfAnalysis.ts"
import { formatBytes } from "../_shared/pdf.ts"

const safe = <T>(work: () => T | undefined): T | undefined => {
  try {
    return work()
  } catch {
    return undefined
  }
}

const iso = (value: Date | undefined): string | undefined => {
  try {
    return value?.toISOString()
  } catch {
    return undefined
  }
}

const orientation = (width: number, height: number): "portrait" | "landscape" | "square" =>
  width > height ? "landscape" : width < height ? "portrait" : "square"

const pageFacts = (document: PDFDocument) => {
  const pages = safe(() => document.getPages()) ?? []
  const sizes = new Map<
    string,
    { width: number; height: number; orientation: string; count: number }
  >()
  let rotated = 0
  for (const page of pages) {
    const { width, height } = page.getSize()
    const rotation = safe(() => page.getRotation().angle) ?? 0
    if (rotation % 360 !== 0) rotated += 1
    const key = `${Math.round(width * 100) / 100}x${Math.round(height * 100) / 100}`
    const current = sizes.get(key)
    if (current === undefined) {
      sizes.set(key, {
        width: Math.round(width * 100) / 100,
        height: Math.round(height * 100) / 100,
        orientation: orientation(width, height),
        count: 1,
      })
    } else {
      current.count += 1
    }
  }
  return { count: pages.length, rotated, sizes: [...sizes.values()] }
}

const xmpInfo = (document: PDFDocument): { xmp: boolean; pdfa?: string; pdfua?: string } => {
  const stream = safe(() => lookupStream(document.catalog, "Metadata"))
  if (stream === undefined) return { xmp: false }
  const text = safe(() => new TextDecoder().decode(pdfStreamBytes(stream))) ?? ""
  const pdfa = /<pdfaid:part>\s*(\d+)\s*<\/pdfaid:part>/u.exec(text)?.[1]
  const pdfua = /<pdfuaid:part>\s*(\d+)\s*<\/pdfuaid:part>/u.exec(text)?.[1]
  return {
    xmp: text.length > 0,
    ...(pdfa === undefined ? {} : { pdfa }),
    ...(pdfua === undefined ? {} : { pdfua }),
  }
}

const formFieldCount = (document: PDFDocument): number => {
  const form = safe(() => lookupDict(document.catalog, "AcroForm"))
  if (form === undefined) return 0
  return safe(() => lookupArray(form, "Fields")?.size()) ?? 0
}

export interface MetadataReport {
  readonly file: {
    readonly name: string
    readonly bytes: number
    readonly version: string | undefined
    readonly linearized: boolean
    readonly objects: number
  }
  readonly pages: {
    readonly count: number
    readonly rotated: number
    readonly sizes: ReadonlyArray<{
      readonly width: number
      readonly height: number
      readonly orientation: string
      readonly count: number
    }>
  }
  readonly metadata: {
    readonly title?: string
    readonly author?: string
    readonly subject?: string
    readonly keywords?: string
    readonly creator?: string
    readonly producer?: string
    readonly creationDate?: string
    readonly modificationDate?: string
  }
  readonly features: {
    readonly tagged: boolean
    readonly language?: string
    readonly xmp: boolean
    readonly pdfa?: string
    readonly pdfua?: string
    readonly formFields: number
    readonly attachments: number
  }
  readonly warnings: ReadonlyArray<string>
}

export const inspectMetadata = (
  file: File,
  document: PDFDocument,
  bytes: Uint8Array,
): MetadataReport => {
  const warnings: Array<string> = []
  const markInfo = safe(() => lookupDict(document.catalog, "MarkInfo"))
  const tagged =
    markInfo === undefined ? false : (safe(() => lookupBoolean(markInfo, "Marked")) ?? false)
  const language = safe(() => lookupString(document.catalog, "Lang"))
  const xmp = xmpInfo(document)
  const attachments = safe(() => pdfEmbeddedFiles(document).files.length) ?? 0
  const title = document.getTitle()
  const author = document.getAuthor()
  const subject = document.getSubject()
  const keywords = document.getKeywords()
  const creator = document.getCreator()
  const producer = document.getProducer()
  const creationDate = iso(document.getCreationDate())
  const modificationDate = iso(document.getModificationDate())
  const metadata = {
    ...(title === undefined ? {} : { title }),
    ...(author === undefined ? {} : { author }),
    ...(subject === undefined ? {} : { subject }),
    ...(keywords === undefined ? {} : { keywords }),
    ...(creator === undefined ? {} : { creator }),
    ...(producer === undefined ? {} : { producer }),
    ...(creationDate === undefined ? {} : { creationDate }),
    ...(modificationDate === undefined ? {} : { modificationDate }),
  }
  if (Object.keys(metadata).length === 0) {
    warnings.push("No document information dictionary fields were found.")
  }
  return {
    file: {
      name: file.name,
      bytes: file.size,
      version: pdfEffectiveVersion(
        pdfHeaderVersion(bytes),
        safe(() => lookupName(document.catalog, "Version")),
      ),
      linearized: pdfIsLinearized(bytes),
      objects: safe(() => document.context.enumerateIndirectObjects().length) ?? 0,
    },
    pages: pageFacts(document),
    metadata,
    features: {
      tagged,
      ...(language === undefined ? {} : { language }),
      ...xmp,
      formFields: formFieldCount(document),
      attachments,
    },
    warnings,
  }
}

const contentRefs = (document: PDFDocument): ReadonlySet<string> => {
  const refs = new Set<string>()
  for (const page of safe(() => document.getPages()) ?? []) {
    const contents = safe(() => page.node.Contents())
    if (contents === undefined) continue
    const add = (value: unknown): void => {
      const stream = value instanceof PDFRef ? safe(() => document.context.lookup(value)) : value
      if (!(stream instanceof PDFStream)) return
      const ref = safe(() => document.context.getObjectRef(stream))
      if (ref !== undefined) refs.add(ref.toString())
    }
    if (contents instanceof PDFArray) {
      for (let index = 0; index < contents.size(); index += 1) add(contents.get(index))
    } else {
      add(contents)
    }
  }
  return refs
}

const streamClass = (stream: PDFStream, content: ReadonlySet<string>, ref: string): string => {
  if (content.has(ref)) return "content"
  const subtype = safe(() => lookupName(stream.dict, "Subtype"))
  const type = safe(() => lookupName(stream.dict, "Type"))
  if (subtype === "Image") return "images"
  if (
    subtype === "Type1C" ||
    subtype === "CIDFontType0C" ||
    subtype === "OpenType" ||
    type === "Font"
  ) {
    return "fonts"
  }
  if (subtype === "EmbeddedFile") return "attachments"
  if (subtype === "XML" || type === "Metadata") return "metadata"
  if (type === "ObjStm") return "objectStreams"
  if (type === "XRef") return "xref"
  if (subtype === "Form") return "forms"
  return "other"
}

const SIZE_LABELS: Readonly<Record<string, string>> = {
  content: "Page content",
  images: "Images",
  fonts: "Embedded fonts",
  attachments: "Attachments",
  metadata: "Metadata",
  objectStreams: "Object streams",
  xref: "Cross-reference",
  forms: "Form XObjects",
  other: "Other streams",
}

export interface SizeReport {
  readonly file: {
    readonly name: string
    readonly bytes: number
    readonly objects: number
    readonly streams: number
  }
  readonly pages: number
  readonly breakdown: ReadonlyArray<{
    readonly key: string
    readonly label: string
    readonly bytes: number
    readonly percent: number
  }>
  readonly overhead: number
}

export const inspectSizes = (file: File, document: PDFDocument): SizeReport => {
  const content = contentRefs(document)
  const totals = new Map<string, number>()
  let streams = 0
  let objects = 0
  for (const [ref, value] of document.context.enumerateIndirectObjects()) {
    objects += 1
    if (!(value instanceof PDFStream)) continue
    streams += 1
    const key = streamClass(value, content, ref.toString())
    const bytes = safe(() => value.sizeInBytes()) ?? 0
    totals.set(key, (totals.get(key) ?? 0) + bytes)
  }
  const streamTotal = [...totals.values()].reduce((sum, value) => sum + value, 0)
  const breakdown = [...totals.entries()]
    .filter(([, bytes]) => bytes > 0)
    .map(([key, bytes]) => ({
      key,
      label: SIZE_LABELS[key] ?? key,
      bytes,
      percent: Math.round((bytes / Math.max(1, file.size)) * 1_000) / 10,
    }))
    .toSorted((left, right) => right.bytes - left.bytes)
  return {
    file: { name: file.name, bytes: file.size, objects, streams },
    pages: safe(() => document.getPageCount()) ?? 0,
    breakdown,
    overhead: Math.max(0, file.size - streamTotal),
  }
}

export const metadataJson = (report: MetadataReport): string => JSON.stringify(report, null, 2)

export const sizeJson = (report: SizeReport): string =>
  JSON.stringify(
    {
      file: report.file,
      pages: report.pages,
      streams: report.breakdown,
      fileOverhead: report.overhead,
    },
    null,
    2,
  )

export const sizeSummary = (report: SizeReport): string =>
  `${formatBytes(report.file.bytes)} across ${report.pages} pages · ${report.file.streams} streams`
