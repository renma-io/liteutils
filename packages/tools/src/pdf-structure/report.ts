import { PDFDict, PDFName, PDFRef, PDFStream } from "pdf-lib"
import type { PDFDocument, PDFPage } from "pdf-lib"
import { B, type Block, type Result } from "@liteutils/toolkit"
import {
  lookupArray,
  lookupBoolean,
  lookupDict,
  lookupName,
  lookupNumber,
  lookupStream,
  lookupString,
  nameTextOf,
  pdfEffectiveVersion,
  pdfEmbeddedFiles,
  pdfHeaderVersion,
  pdfIsLinearized,
  pdfMimeTypeFor,
  pdfStreamBytes,
} from "../_shared/pdfAnalysis.ts"
import {
  colorSpaceLabel,
  contentColorUsage,
  filterLabel,
  pageContentBytes,
  type ColorUsage,
} from "./colors.ts"

export const PDF_VIEWS = [
  "overview",
  "pages",
  "fonts",
  "colors",
  "structure",
  "version",
] as const

export type PdfView = (typeof PDF_VIEWS)[number]

export interface PdfFileFacts {
  readonly name: string
  readonly size: number
  readonly headerVersion: string | undefined
  readonly catalogVersion: string | undefined
  readonly effectiveVersion: string | undefined
  readonly linearized: boolean
}

export interface PdfPageFacts {
  readonly page: number
  readonly width: number | undefined
  readonly height: number | undefined
  readonly mediaX: number | undefined
  readonly mediaY: number | undefined
  readonly rotation: number
  readonly orientation: "portrait" | "landscape" | "square" | "unknown"
  readonly paper: string
}

export interface PdfFontFacts {
  readonly name: string
  readonly subtype: string
  readonly encoding: string
  readonly embedded: boolean
  readonly toUnicode: boolean
  readonly pages: ReadonlyArray<number>
  readonly unknown: boolean
}

export interface PdfImageFacts {
  readonly name: string
  readonly pages: ReadonlyArray<number>
  readonly width: number | undefined
  readonly height: number | undefined
  readonly colorSpace: string
  readonly bitsPerComponent: number | undefined
  readonly filter: string
  readonly imageMask: boolean
}

export interface PdfColorFacts {
  readonly space: string
  readonly fill: number
  readonly stroke: number
}

export interface PdfAttachmentFacts {
  readonly name: string
  readonly mimeType: string
  readonly description: string | undefined
  readonly declaredSize: number | undefined
}

export interface PdfMetadataFacts {
  readonly title: string | undefined
  readonly author: string | undefined
  readonly subject: string | undefined
  readonly keywords: string | undefined
  readonly creator: string | undefined
  readonly producer: string | undefined
  readonly creationDate: string | undefined
  readonly modificationDate: string | undefined
}

export interface PdfFeatureFacts {
  readonly namesTrees: ReadonlyArray<string>
  readonly outlines: number
  readonly formFields: number
  readonly tagged: boolean
  readonly language: string | undefined
  readonly pdfa: string | undefined
  readonly pdfua: string | undefined
  readonly xmp: boolean
  readonly objectCount: number
}

export interface PdfReport {
  readonly file: PdfFileFacts
  readonly pages: ReadonlyArray<PdfPageFacts>
  readonly fonts: ReadonlyArray<PdfFontFacts>
  readonly images: ReadonlyArray<PdfImageFacts>
  readonly colors: ReadonlyArray<PdfColorFacts>
  readonly attachments: ReadonlyArray<PdfAttachmentFacts>
  readonly metadata: PdfMetadataFacts
  readonly features: PdfFeatureFacts
  readonly issues: ReadonlyArray<string>
}

const safe = <T>(work: () => T | undefined): T | undefined => {
  try {
    return work()
  } catch {
    return undefined
  }
}

const isoDate = (value: Date | undefined): string | undefined => {
  try {
    return value?.toISOString()
  } catch {
    return undefined
  }
}

const round = (value: number, digits = 2): string => {
  const factor = 10 ** digits
  return String(Math.round(value * factor) / factor)
}

const formatPoints = (value: number): string => round(value, 2)

const formatInches = (points: number): string => (points / 72).toFixed(2)

const formatMillimetres = (points: number): string => (points / (72 / 25.4)).toFixed(1)

const ORIENTATION_NAMES = {
  portrait: "portrait",
  landscape: "landscape",
  square: "square",
  unknown: "unknown",
} as const

const PAPER_SIZES: ReadonlyArray<{
  readonly name: string
  readonly width: number
  readonly height: number
}> = [
  { name: "Letter", width: 612, height: 792 },
  { name: "Legal", width: 612, height: 1008 },
  { name: "Tabloid", width: 792, height: 1224 },
  { name: "Ledger", width: 1224, height: 792 },
  { name: "Executive", width: 522, height: 756 },
  { name: "Statement", width: 396, height: 612 },
  { name: "A3", width: 841.89, height: 1190.55 },
  { name: "A4", width: 595.28, height: 841.89 },
  { name: "A5", width: 419.53, height: 595.28 },
  { name: "B5", width: 498.9, height: 708.66 },
]

const paperName = (width: number, height: number): string => {
  for (const paper of PAPER_SIZES) {
    const exact =
      (Math.abs(width - paper.width) <= 1.5 && Math.abs(height - paper.height) <= 1.5) ||
      (Math.abs(width - paper.height) <= 1.5 && Math.abs(height - paper.width) <= 1.5)
    if (exact) return paper.name
  }
  return "Custom"
}

const orientationOf = (
  width: number | undefined,
  height: number | undefined,
  rotation: number,
): PdfPageFacts["orientation"] => {
  if (width === undefined || height === undefined) return "unknown"
  const turns = ((rotation % 360) + 360) % 360
  const displayedWidth = turns === 90 || turns === 270 ? height : width
  const displayedHeight = turns === 90 || turns === 270 ? width : height
  if (displayedWidth === displayedHeight) return "square"
  return displayedWidth > displayedHeight ? "landscape" : "portrait"
}

const pageFacts = (page: PDFPage, index: number): PdfPageFacts => {
  try {
    const box = page.getMediaBox()
    const width = Number.isFinite(box.width) && box.width > 0 ? box.width : undefined
    const height = Number.isFinite(box.height) && box.height > 0 ? box.height : undefined
    const rawRotation = page.getRotation().angle
    const rotation = Number.isFinite(rawRotation) ? ((rawRotation % 360) + 360) % 360 : 0
    return {
      page: index + 1,
      width,
      height,
      mediaX: Number.isFinite(box.x) ? box.x : undefined,
      mediaY: Number.isFinite(box.y) ? box.y : undefined,
      rotation,
      orientation: orientationOf(width, height, rotation),
      paper: width === undefined || height === undefined ? "Unknown" : paperName(width, height),
    }
  } catch {
    return {
      page: index + 1,
      width: undefined,
      height: undefined,
      mediaX: undefined,
      mediaY: undefined,
      rotation: 0,
      orientation: "unknown",
      paper: "Unknown",
    }
  }
}

const hasFontFile = (descriptor: PDFDict | undefined): boolean => {
  if (descriptor === undefined) return false
  return ["FontFile", "FontFile2", "FontFile3"].some((key) =>
    descriptor.has(PDFName.of(key)),
  )
}

const encodingLabel = (font: PDFDict): string => {
  const encoding = font.lookup(PDFName.of("Encoding"))
  const name = nameTextOf(encoding)
  if (name !== undefined) return name
  if (encoding instanceof PDFDict) {
    return lookupName(encoding, "BaseEncoding") ?? "Custom"
  }
  return "Standard"
}

interface FontDetails {
  readonly name: string
  readonly subtype: string
  readonly encoding: string
  readonly embedded: boolean
  readonly toUnicode: boolean
  readonly unknown: boolean
}

const fontDetails = (font: PDFDict): FontDetails => {
  const subtype = lookupName(font, "Subtype") ?? "Unknown"
  let baseFont = lookupName(font, "BaseFont")
  let descriptor = lookupDict(font, "FontDescriptor")
  let embedded = subtype === "Type3" || hasFontFile(descriptor)
  if (subtype === "Type0") {
    const descendants = lookupArray(font, "DescendantFonts")
    const descendant = descendants?.lookupMaybe(0, PDFDict)
    if (descendant !== undefined) {
      baseFont ??= lookupName(descendant, "BaseFont")
      descriptor = descriptor ?? lookupDict(descendant, "FontDescriptor")
      embedded = embedded || hasFontFile(descriptor)
    }
  }
  return {
    name: baseFont ?? "(unnamed)",
    subtype,
    encoding: encodingLabel(font),
    embedded,
    toUnicode: lookupStream(font, "ToUnicode") !== undefined,
    unknown: subtype === "Unknown" || baseFont === undefined,
  }
}

interface MutableFont {
  name: string
  subtype: string
  encoding: string
  embedded: boolean
  toUnicode: boolean
  unknown: boolean
  readonly pages: Set<number>
}

const collectFonts = (
  pages: ReadonlyArray<PDFPage>,
): { readonly facts: ReadonlyArray<PdfFontFacts>; readonly issues: ReadonlyArray<string> } => {
  const found = new Map<string, MutableFont>()
  const issues: Array<string> = []

  const add = (record: MutableFont, page: number): void => {
    record.pages.add(page)
  }

  for (const [index, page] of pages.entries()) {
    let resources: PDFDict | undefined
    try {
      resources = page.node.Resources()
    } catch {
      issues.push(`Page ${index + 1} has unreadable resources; its fonts were skipped.`)
      continue
    }
    const fonts = resources === undefined ? undefined : safe(() => lookupDict(resources, "Font"))
    if (fonts === undefined) continue
    for (const [key, raw] of fonts.entries()) {
      const id = raw instanceof PDFRef ? raw.toString() : `direct:${index + 1}:${key.asString()}`
      const pageNumber = index + 1
      try {
        const font =
          raw instanceof PDFDict
            ? raw
            : raw instanceof PDFRef
              ? fonts.lookupMaybe(key, PDFDict)
              : undefined
        if (font === undefined) {
          const existing = found.get(id)
          const record =
            existing ??
            {
              name: "Unknown",
              subtype: "Unknown",
              encoding: "Unknown",
              embedded: false,
              toUnicode: false,
              unknown: true,
              pages: new Set<number>(),
            }
          add(record, pageNumber)
          found.set(id, record)
          issues.push(`Page ${pageNumber} font “${key.decodeText()}” is not a font dictionary.`)
          continue
        }
        const details = fontDetails(font)
        const existing = found.get(id)
        const record =
          existing ??
          {
            ...details,
            pages: new Set<number>(),
          }
        add(record, pageNumber)
        found.set(id, record)
      } catch {
        issues.push(`Page ${pageNumber} font “${key.decodeText()}” could not be read.`)
      }
    }
  }

  const facts = [...found.values()]
    .map((record) => ({
      name: record.name,
      subtype: record.subtype,
      encoding: record.encoding,
      embedded: record.embedded,
      toUnicode: record.toUnicode,
      pages: [...record.pages].toSorted((left, right) => left - right),
      unknown: record.unknown,
    }))
    .toSorted((left, right) =>
      left.name === right.name
        ? left.subtype === right.subtype
          ? 0
          : left.subtype < right.subtype
            ? -1
            : 1
        : left.name < right.name
          ? -1
          : 1,
    )
  return { facts, issues }
}

interface MutableImage {
  readonly name: string
  readonly pages: Set<number>
  readonly width: number | undefined
  readonly height: number | undefined
  readonly colorSpace: string
  readonly bitsPerComponent: number | undefined
  readonly filter: string
  readonly imageMask: boolean
}

const collectImages = (
  pages: ReadonlyArray<PDFPage>,
): { readonly facts: ReadonlyArray<PdfImageFacts>; readonly issues: ReadonlyArray<string> } => {
  const found = new Map<string, MutableImage>()
  const issues: Array<string> = []

  const addImage = (id: string, pageNumber: number, name: string, image: MutableImage): void => {
    const existing = found.get(id)
    if (existing === undefined) {
      const record: MutableImage = { ...image, name, pages: new Set([pageNumber]) }
      found.set(id, record)
      return
    }
    existing.pages.add(pageNumber)
  }

  const walk = (
    resources: PDFDict,
    pageNumber: number,
    depth: number,
    seen: Set<string>,
  ): void => {
    if (depth > 8) return
    const xobjects = safe(() => lookupDict(resources, "XObject"))
    if (xobjects === undefined) return
    for (const [key, raw] of xobjects.entries()) {
      const id = `page-${pageNumber}:${key.asString()}`
      if (seen.has(id)) continue
      seen.add(id)
      try {
        const stream = xobjects.lookupMaybe(key, PDFStream)
        if (stream === undefined) continue
        const subtype = lookupName(stream.dict, "Subtype")
        if (subtype === "Image") {
          const colorSpaceRaw = stream.dict.lookup(PDFName.of("ColorSpace"))
          const imageMask = lookupBoolean(stream.dict, "ImageMask") ?? false
          const image: MutableImage = {
            name: key.decodeText(),
            pages: new Set<number>(),
            width: lookupNumber(stream.dict, "Width"),
            height: lookupNumber(stream.dict, "Height"),
            colorSpace: imageMask
              ? "Image mask"
              : colorSpaceLabel(colorSpaceRaw, resources),
            bitsPerComponent: lookupNumber(stream.dict, "BitsPerComponent"),
            filter: filterLabel(stream.dict),
            imageMask,
          }
          addImage(raw.toString(), pageNumber, key.decodeText(), image)
        } else if (subtype === "Form") {
          const nested = safe(() => lookupDict(stream.dict, "Resources")) ?? resources
          walk(nested, pageNumber, depth + 1, seen)
        }
      } catch {
        issues.push(`Page ${pageNumber} XObject “${key.decodeText()}” could not be read.`)
      }
    }
  }

  for (const [index, page] of pages.entries()) {
    try {
      const resources = page.node.Resources()
      if (resources !== undefined) walk(resources, index + 1, 0, new Set<string>())
    } catch {
      issues.push(`Page ${index + 1} has unreadable resources; its images were skipped.`)
    }
  }

  const facts = [...found.values()]
    .map((record) => ({
      name: record.name,
      pages: [...record.pages].toSorted((left, right) => left - right),
      width: record.width,
      height: record.height,
      colorSpace: record.colorSpace,
      bitsPerComponent: record.bitsPerComponent,
      filter: record.filter,
      imageMask: record.imageMask,
    }))
    .toSorted((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0))
  return { facts, issues }
}

interface MutableColor {
  fill: number
  stroke: number
}

const collectColors = (
  pages: ReadonlyArray<PDFPage>,
): { readonly facts: ReadonlyArray<PdfColorFacts>; readonly issues: ReadonlyArray<string> } => {
  const found = new Map<string, MutableColor>()
  const issues: Array<string> = []

  for (const [index, page] of pages.entries()) {
    try {
      const resources = page.node.Resources()
      const bytes = pageContentBytes(page.node.Contents())
      if (bytes.byteLength === 0) continue
      const usage: ColorUsage = contentColorUsage(bytes, (name) =>
        colorSpaceLabel(PDFName.of(name), resources),
      )
      for (const [space, count] of usage.fill) {
        const record = found.get(space) ?? { fill: 0, stroke: 0 }
        record.fill += count
        found.set(space, record)
      }
      for (const [space, count] of usage.stroke) {
        const record = found.get(space) ?? { fill: 0, stroke: 0 }
        record.stroke += count
        found.set(space, record)
      }
    } catch {
      issues.push(`Page ${index + 1} content colours could not be read.`)
    }
  }

  const facts = [...found.entries()]
    .map(([space, record]) => ({ space, fill: record.fill, stroke: record.stroke }))
    .toSorted((left, right) => (left.space < right.space ? -1 : left.space > right.space ? 1 : 0))
  return { facts, issues }
}

const countOutlines = (document: PDFDocument): number => {
  try {
    const outlines = lookupDict(document.catalog, "Outlines")
    if (outlines === undefined) return 0
    const first = outlines.lookupMaybe(PDFName.of("First"), PDFDict)
    if (first === undefined) return 0
    const seen = new Set<string>()
    const stack: Array<PDFDict> = [first]
    let count = 0
    while (stack.length > 0 && count < 10_000) {
      const node = stack.pop()
      if (node === undefined) break
      const ref = document.context.getObjectRef(node)
      if (ref !== undefined) {
        const id = ref.toString()
        if (seen.has(id)) continue
        seen.add(id)
      }
      count += 1
      const next = node.lookupMaybe(PDFName.of("Next"), PDFDict)
      if (next !== undefined) stack.push(next)
      const child = node.lookupMaybe(PDFName.of("First"), PDFDict)
      if (child !== undefined) stack.push(child)
    }
    return count
  } catch {
    return 0
  }
}

const formFieldCount = (document: PDFDocument): number => {
  try {
    const form = lookupDict(document.catalog, "AcroForm")
    const fields = form === undefined ? undefined : lookupArray(form, "Fields")
    return fields?.size() ?? 0
  } catch {
    return 0
  }
}

const xmpFacts = (
  document: PDFDocument,
): { readonly pdfa: string | undefined; readonly pdfua: string | undefined; readonly xmp: boolean } => {
  const stream = safe(() => lookupStream(document.catalog, "Metadata"))
  if (stream === undefined) return { pdfa: undefined, pdfua: undefined, xmp: false }
  try {
    const xml = new TextDecoder("utf-8").decode(pdfStreamBytes(stream))
    const part = /pdfaid:part="?([0-9]+)"?/u.exec(xml)?.[1]
    const conformance = /pdfaid:conformance="?([A-Za-z0-9]+)"?/u.exec(xml)?.[1]
    const ua = /pdfuaid:part="?([0-9]+)"?/u.exec(xml)?.[1]
    return {
      pdfa:
        part === undefined
          ? undefined
          : conformance === undefined
            ? `PDF/A-${part}`
            : `PDF/A-${part}${conformance.toLowerCase()}`,
      pdfua: ua === undefined ? undefined : `PDF/UA-${ua}`,
      xmp: xml.trim().length > 0,
    }
  } catch {
    return { pdfa: undefined, pdfua: undefined, xmp: true }
  }
}

const namesTrees = (document: PDFDocument): ReadonlyArray<string> => {
  try {
    const names = lookupDict(document.catalog, "Names")
    if (names === undefined) return []
    return names
      .keys()
      .map((key) => key.decodeText())
      .toSorted()
  } catch {
    return []
  }
}

const metadataFacts = (document: PDFDocument): PdfMetadataFacts => ({
  title: safe(() => document.getTitle()),
  author: safe(() => document.getAuthor()),
  subject: safe(() => document.getSubject()),
  keywords: safe(() => document.getKeywords()),
  creator: safe(() => document.getCreator()),
  producer: safe(() => document.getProducer()),
  creationDate: safe(() => isoDate(document.getCreationDate())),
  modificationDate: safe(() => isoDate(document.getModificationDate())),
})

/** Build a plain, structured report. Section failures become issues, not throws. */
export const inspectPdfDocument = (
  file: File,
  document: PDFDocument,
  bytes: Uint8Array,
): PdfReport => {
  const issues: Array<string> = []
  let pages: ReadonlyArray<PDFPage> = []
  try {
    pages = document.getPages()
  } catch {
    issues.push("The page tree could not be read.")
  }

  const headerVersion = pdfHeaderVersion(bytes)
  const catalogVersion = safe(() => lookupName(document.catalog, "Version"))
  const embedded = safe(() => pdfEmbeddedFiles(document)) ?? { files: [], issues: [] }
  issues.push(...embedded.issues)
  const fonts = collectFonts(pages)
  issues.push(...fonts.issues)
  const images = collectImages(pages)
  issues.push(...images.issues)
  const colors = collectColors(pages)
  issues.push(...colors.issues)
  const xmp = xmpFacts(document)
  let objectCount = 0
  try {
    objectCount = document.context.enumerateIndirectObjects().length
  } catch {
    issues.push("The indirect object table could not be counted.")
  }
  const markInfo = safe(() => lookupDict(document.catalog, "MarkInfo"))

  return {
    file: {
      name: file.name,
      size: file.size,
      headerVersion,
      catalogVersion,
      effectiveVersion: pdfEffectiveVersion(headerVersion, catalogVersion),
      linearized: pdfIsLinearized(bytes),
    },
    pages: pages.map((page, index) => pageFacts(page, index)),
    fonts: fonts.facts,
    images: images.facts,
    colors: colors.facts,
    attachments: embedded.files.map((attachment) => ({
      name: attachment.name,
      mimeType: pdfMimeTypeFor(attachment.mimeType, attachment.name),
      description: attachment.description,
      declaredSize: attachment.declaredSize,
    })),
    metadata: metadataFacts(document),
    features: {
      namesTrees: namesTrees(document),
      outlines: countOutlines(document),
      formFields: formFieldCount(document),
      tagged:
        (markInfo !== undefined && lookupBoolean(markInfo, "Marked") === true) ||
        document.catalog.has(PDFName.of("StructTreeRoot")),
      language: safe(() => lookupString(document.catalog, "Lang")),
      pdfa: xmp.pdfa,
      pdfua: xmp.pdfua,
      xmp: xmp.xmp,
      objectCount,
    },
    issues,
  }
}

const pageRanges = (pages: ReadonlyArray<number>): string => {
  if (pages.length === 0) return "none"
  const sorted = [...new Set(pages)].toSorted((left, right) => left - right)
  const chunks: Array<string> = []
  let start = sorted[0] ?? 1
  let previous = start
  for (const page of sorted.slice(1)) {
    if (page === previous + 1) {
      previous = page
      continue
    }
    chunks.push(start === previous ? String(start) : `${start}-${previous}`)
    start = page
    previous = page
  }
  chunks.push(start === previous ? String(start) : `${start}-${previous}`)
  return chunks.join(", ")
}

const pageDetailText = (page: PdfPageFacts): string => {
  if (page.width === undefined || page.height === undefined) {
    return `Page ${page.page}: unknown size · ${ORIENTATION_NAMES[page.orientation]}`
  }
  return [
    `Page ${page.page}: ${formatPoints(page.width)} × ${formatPoints(page.height)} pt`,
    `${formatInches(page.width)} × ${formatInches(page.height)} in`,
    `${formatMillimetres(page.width)} × ${formatMillimetres(page.height)} mm`,
    ORIENTATION_NAMES[page.orientation],
    `${page.rotation}°`,
    page.paper,
  ].join(" · ")
}

const uniqueSizes = (pages: ReadonlyArray<PdfPageFacts>): string => {
  const counts = new Map<string, number>()
  for (const page of pages) {
    const key =
      page.width === undefined || page.height === undefined
        ? "Unknown"
        : `${page.paper} ${ORIENTATION_NAMES[page.orientation]}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([label, count]) => `${label} (${count})`)
    .join(", ")
}

const metadataRows = (metadata: PdfMetadataFacts): ReadonlyArray<ReadonlyArray<string>> => {
  const rows: Array<ReadonlyArray<string>> = []
  for (const [label, value] of [
    ["Title", metadata.title],
    ["Author", metadata.author],
    ["Subject", metadata.subject],
    ["Keywords", metadata.keywords],
    ["Creator", metadata.creator],
    ["Producer", metadata.producer],
    ["Created", metadata.creationDate],
    ["Modified", metadata.modificationDate],
  ] as const) {
    if (value !== undefined && value.trim().length > 0) rows.push([label, value])
  }
  return rows
}

const featureRows = (features: PdfFeatureFacts, report: PdfReport): ReadonlyArray<ReadonlyArray<string>> => [
  ["PDF version", report.file.effectiveVersion ?? "Unknown"],
  ["Linearized", report.file.linearized ? "Yes" : "No"],
  ["Tagged", features.tagged ? "Yes" : "No"],
  ["Language", features.language ?? "Not declared"],
  ["PDF/A", features.pdfa ?? "Not declared"],
  ["PDF/UA", features.pdfua ?? "Not declared"],
  ["Outlines", String(features.outlines)],
  ["Form fields", String(features.formFields)],
  ["Name trees", features.namesTrees.length === 0 ? "None" : features.namesTrees.join(", ")],
  ["Embedded files", String(report.attachments.length)],
  ["XMP metadata", features.xmp ? "Yes" : "No"],
  ["Objects", String(features.objectCount)],
]

const tableRows = <T>(
  items: ReadonlyArray<T>,
  limit: number,
  row: (item: T) => ReadonlyArray<string>,
): { readonly rows: ReadonlyArray<ReadonlyArray<string>>; readonly more: number } => {
  const shown = items.slice(0, limit)
  return { rows: shown.map(row), more: Math.max(0, items.length - shown.length) }
}

const jsonBlock = (report: PdfReport, view: PdfView): Block => B.json({ view, ...report })

/** Render one focused page from the same structured report. */
export const renderPdfReport = (report: PdfReport, view: PdfView): Result => {
  const blocks: Array<Block> = []
  const text: Array<string> = []
  const unknownPages = report.pages
    .filter((page) => page.width === undefined || page.height === undefined)
    .map((page) => page.page)
  const unknownNotice =
    unknownPages.length === 0
      ? undefined
      : B.notice(
          "warn",
          "Some page sizes are unknown",
          `Pages ${pageRanges(unknownPages)} have no readable MediaBox. The page count is still exact.`,
        )
  const zeroNotice =
    report.pages.length === 0
      ? B.notice(
          "info",
          "No pages",
          "This PDF has no page tree entries. Add a page and inspect the file again.",
        )
      : undefined

  switch (view) {
    case "overview": {
      text.push(
        `PDF Page Counter · ${report.file.name}`,
        `Pages: ${report.pages.length}`,
        `PDF version: ${report.file.effectiveVersion ?? "Unknown"}`,
        `File size: ${formatBytes(report.file.size)}`,
        ...(report.pages.length > 0 ? [`Page sizes: ${uniqueSizes(report.pages)}`] : []),
        ...(unknownPages.length > 0 ? [`Unknown size on pages: ${pageRanges(unknownPages)}`] : []),
      )
      blocks.push(
        B.metric("Pages", String(report.pages.length), {
          caption: `${formatBytes(report.file.size)} · PDF ${report.file.effectiveVersion ?? "unknown"}`,
        }),
        B.stats([
          ["Pages", String(report.pages.length)],
          ["PDF version", report.file.effectiveVersion ?? "Unknown"],
          ["File size", formatBytes(report.file.size)],
          ["Page sizes", uniqueSizes(report.pages) || "None"],
          ["Rotated pages", String(report.pages.filter((page) => page.rotation !== 0).length)],
          ["Linearized", report.file.linearized ? "Yes" : "No"],
        ]),
        ...(zeroNotice === undefined ? [] : [zeroNotice]),
        ...(unknownNotice === undefined ? [] : [unknownNotice]),
        jsonBlock(report, view),
      )
      break
    }
    case "pages": {
      const table = tableRows(report.pages, 250, (page) => [
        String(page.page),
        page.width === undefined || page.height === undefined
          ? "Unknown"
          : `${formatPoints(page.width)} × ${formatPoints(page.height)} pt`,
        page.width === undefined ? "Unknown" : `${formatInches(page.width)} × ${formatInches(page.height ?? 0)} in`,
        ORIENTATION_NAMES[page.orientation],
        `${page.rotation}°`,
        page.paper,
      ])
      text.push(
        `PDF Page Size & Orientation · ${report.file.name}`,
        `Pages: ${report.pages.length}`,
        ...report.pages.map((page) => pageDetailText(page)),
        ...(table.more > 0 ? [`… ${table.more} more pages in the full JSON report`] : []),
      )
      blocks.push(
        B.stats([
          ["Pages", String(report.pages.length)],
          ["Distinct sizes", String(new Set(report.pages.map((page) => `${page.width}x${page.height}`)).size)],
          ["Rotated", String(report.pages.filter((page) => page.rotation !== 0).length)],
          ["Unknown", String(unknownPages.length)],
        ]),
        B.table(["Page", "Size", "Inches", "Orientation", "Rotation", "Paper"], table.rows),
        ...(table.more > 0
          ? [B.notice("info", "Large document", `${table.more} more pages are listed in the JSON report.`)]
          : []),
        ...(zeroNotice === undefined ? [] : [zeroNotice]),
        ...(unknownNotice === undefined ? [] : [unknownNotice]),
        jsonBlock(report, view),
      )
      break
    }
    case "fonts": {
      const embedded = report.fonts.filter((font) => font.embedded).length
      const unicode = report.fonts.filter((font) => font.toUnicode).length
      const unknown = report.fonts.filter((font) => font.unknown).length
      const table = tableRows(report.fonts, 250, (font) => [
        font.name,
        font.subtype,
        font.encoding,
        font.embedded ? "Yes" : "No",
        font.toUnicode ? "Yes" : "No",
        pageRanges(font.pages),
      ])
      text.push(
        `PDF Font Inspector · ${report.file.name}`,
        `Fonts: ${report.fonts.length} · Embedded: ${embedded} · Unicode maps: ${unicode}`,
        ...report.fonts.map(
          (font) =>
            `${font.name} · ${font.subtype} · ${font.encoding} · ${font.embedded ? "embedded" : "not embedded"} · pages ${pageRanges(font.pages)}`,
        ),
        ...(report.fonts.length === 0
          ? ["No font resources were declared. The pages may be blank, image-only or vector-only."]
          : []),
      )
      blocks.push(
        B.stats([
          ["Fonts", String(report.fonts.length)],
          ["Embedded", String(embedded)],
          ["Not embedded", String(report.fonts.length - embedded)],
          ["Unicode maps", String(unicode)],
          ["Unknown entries", String(unknown)],
        ]),
        ...(report.fonts.length === 0
          ? [
              B.notice(
                "info",
                "No font resources",
                "This PDF declares no fonts. Pages may be blank, vector-only or image-only.",
              ),
            ]
          : [B.table(["Font", "Type", "Encoding", "Embedded", "Unicode", "Pages"], table.rows)]),
        ...(table.more > 0
          ? [B.notice("info", "Large document", `${table.more} more fonts are listed in the JSON report.`)]
          : []),
        ...(unknown > 0
          ? [
              B.notice(
                "warn",
                "Some font entries are incomplete",
                "A font dictionary is missing its subtype or base name. It is listed as unknown rather than guessed.",
              ),
            ]
          : []),
        jsonBlock(report, view),
      )
      break
    }
    case "colors": {
      const operatorCount = report.colors.reduce(
        (total, color) => total + color.fill + color.stroke,
        0,
      )
      const imageTable = tableRows(report.images, 250, (image) => [
        image.name,
        pageRanges(image.pages),
        image.width === undefined || image.height === undefined
          ? "Unknown"
          : `${image.width} × ${image.height}`,
        image.colorSpace,
        image.bitsPerComponent === undefined ? "?" : String(image.bitsPerComponent),
        image.filter,
      ])
      const colorTable = report.colors.map((color) => [
        color.space,
        String(color.fill),
        String(color.stroke),
      ])
      text.push(
        `PDF Color Space Inspector · ${report.file.name}`,
        `Images: ${report.images.length} · Color operators: ${operatorCount} · Color spaces: ${report.colors.map((color) => color.space).join(", ") || "none"}`,
        ...report.images.map(
          (image) =>
            `${image.name} · pages ${pageRanges(image.pages)} · ${image.colorSpace}${image.width === undefined ? "" : ` · ${image.width} × ${image.height}`}`,
        ),
        ...report.colors.map(
          (color) => `${color.space}: ${color.fill} fill, ${color.stroke} stroke`,
        ),
        ...(report.images.length === 0 && operatorCount === 0
          ? ["No image XObjects or explicit color operators were found."]
          : []),
      )
      blocks.push(
        B.stats([
          ["Images", String(report.images.length)],
          ["Image spaces", String(new Set(report.images.map((image) => image.colorSpace)).size)],
          ["Color operators", String(operatorCount)],
          ["Content spaces", String(report.colors.length)],
        ]),
        ...(report.images.length === 0
          ? []
          : [B.table(["Image", "Pages", "Pixels", "Color space", "Bits", "Filter"], imageTable.rows)]),
        ...(report.colors.length === 0
          ? []
          : [B.table(["Color space", "Fill", "Stroke"], colorTable)]),
        ...(report.images.length === 0 && operatorCount === 0
          ? [
              B.notice(
                "info",
                "No explicit color spaces",
                "This PDF has no image XObjects and no colour-setting content operators. Vector shapes may use the page default.",
              ),
            ]
          : []),
        ...(imageTable.more > 0
          ? [B.notice("info", "Large document", `${imageTable.more} more images are listed in the JSON report.`)]
          : []),
        jsonBlock(report, view),
      )
      break
    }
    case "structure": {
      const rows = metadataRows(report.metadata)
      const featureTable = featureRows(report.features, report)
      const attachmentTable = report.attachments.map((attachment) => [
        attachment.name,
        attachment.mimeType,
        attachment.declaredSize === undefined ? "Unknown" : formatBytes(attachment.declaredSize),
        attachment.description ?? "",
      ])
      text.push(
        `PDF Structure Inspector · ${report.file.name}`,
        `Pages: ${report.pages.length} · Objects: ${report.features.objectCount} · PDF ${report.file.effectiveVersion ?? "unknown"} · ${formatBytes(report.file.size)}`,
        ...rows.map(([label, value]) => `${label}: ${value}`),
        `Output intent: ${report.features.pdfa ?? "none"}${report.features.pdfua === undefined ? "" : ` · ${report.features.pdfua}`}`,
        `Fonts: ${report.fonts.length} · Images: ${report.images.length} · Attachments: ${report.attachments.length}`,
        `Tagged: ${report.features.tagged ? "yes" : "no"} · Outlines: ${report.features.outlines} · Form fields: ${report.features.formFields}`,
        ...report.issues.map((issue) => `Note: ${issue}`),
      )
      blocks.push(
        B.stats([
          ["Pages", String(report.pages.length)],
          ["Objects", String(report.features.objectCount)],
          ["Fonts", String(report.fonts.length)],
          ["Images", String(report.images.length)],
          ["Attachments", String(report.attachments.length)],
          ["Form fields", String(report.features.formFields)],
          ["File size", formatBytes(report.file.size)],
          ["PDF version", report.file.effectiveVersion ?? "Unknown"],
        ]),
        ...(rows.length === 0
          ? [
              B.notice(
                "info",
                "No document information",
                "The PDF has no title, author, subject or other Info dictionary entries.",
              ),
            ]
          : [B.table(["Metadata", "Value"], rows)]),
        B.table(["Feature", "Value"], featureTable),
        ...(attachmentTable.length === 0
          ? []
          : [B.table(["Attachment", "Type", "Declared size", "Description"], attachmentTable)]),
        ...(zeroNotice === undefined ? [] : [zeroNotice]),
        ...(unknownNotice === undefined ? [] : [unknownNotice]),
        ...(report.issues.length === 0
          ? []
          : [
              B.notice(
                "warn",
                "Some structure could not be read",
                report.issues.join("\n"),
              ),
            ]),
        jsonBlock(report, view),
      )
      break
    }
    case "version": {
      const features = report.features
      text.push(
        `PDF Version Checker · ${report.file.name}`,
        `Header: ${report.file.headerVersion ?? "Not recognised"}`,
        `Catalog override: ${report.file.catalogVersion ?? "None"}`,
        `Effective version: ${report.file.effectiveVersion ?? "Unknown"}`,
        `Linearized: ${report.file.linearized ? "Yes" : "No"}`,
        `PDF/A: ${features.pdfa ?? "Not declared"}`,
        `PDF/UA: ${features.pdfua ?? "Not declared"}`,
        `Pages: ${report.pages.length} · Objects: ${features.objectCount}`,
        ...(report.file.headerVersion === undefined
          ? ["The header does not contain a version token; the catalog value is used instead."]
          : []),
      )
      blocks.push(
        B.stats([
          ["Header", report.file.headerVersion ?? "Not recognised"],
          ["Catalog override", report.file.catalogVersion ?? "None"],
          ["Effective version", report.file.effectiveVersion ?? "Unknown"],
          ["Linearized", report.file.linearized ? "Yes" : "No"],
          ["PDF/A", features.pdfa ?? "Not declared"],
          ["PDF/UA", features.pdfua ?? "Not declared"],
          ["Objects", String(features.objectCount)],
        ]),
        B.table(["Version", "Value"], [
          ["Header", report.file.headerVersion ?? "Not recognised"],
          ["Catalog", report.file.catalogVersion ?? "None"],
          ["Effective", report.file.effectiveVersion ?? "Unknown"],
        ]),
        ...(report.file.headerVersion === undefined
          ? [
              B.notice(
                "warn",
                "No header version",
                "The first bytes do not contain a %PDF-x.y token. The catalog Version entry is the only version evidence.",
              ),
            ]
          : []),
        ...(report.file.catalogVersion !== undefined &&
        report.file.headerVersion !== undefined &&
        report.file.catalogVersion !== report.file.headerVersion
          ? [
              B.notice(
                "info",
                "Catalog version override",
                `The header says ${report.file.headerVersion}, while the catalog declares ${report.file.catalogVersion}. Readers use the newer version.`,
              ),
            ]
          : []),
        jsonBlock(report, view),
      )
      break
    }
  }

  return { blocks, primaryText: text.join("\n") }
}

const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${round(bytes / 1024, 1)} KB`
  return `${round(bytes / (1024 * 1024), 2)} MB`
}
