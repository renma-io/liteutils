import type { ToolRunInput } from "@liteutils/domain"
import type { PDFDocument as PdfLibDocument, PDFFont, PDFImage } from "pdf-lib"
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  PageViewport,
} from "pdfjs-dist"
import type { ToolModule } from "../index.ts"
import {
  baseName,
  clamp,
  defineTool,
  fail,
  formatBytes,
  makeFile,
  optionBoolean,
  optionNumber,
  optionString,
  requireFile,
  requireFiles,
  withSuffix,
} from "./core.ts"

const PDF_MIME = "application/pdf"
const PNG_MIME = "image/png"
const JPEG_MIME = "image/jpeg"
const MAX_RENDER_SIDE = 12_000
const MAX_RENDER_PIXELS = 40_000_000
const MAX_VISUAL_PAGES = 24

const IMAGE_MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  bmp: "image/bmp",
  svg: "image/svg+xml",
}

interface RgbValue {
  readonly r: number
  readonly g: number
  readonly b: number
}

interface PdfTextItem {
  readonly str: string
  readonly hasEOL: boolean
  readonly transform: ReadonlyArray<number>
  readonly width: number
  readonly height: number
}

interface PdfBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

interface ExtractedPage {
  readonly text: string
  readonly itemCount: number
}

interface TextDifference {
  readonly added: ReadonlyArray<string>
  readonly removed: ReadonlyArray<string>
}

type PageState = "same" | "changed" | "added" | "removed" | "no-text"

interface PageStatus {
  readonly page: number
  readonly state: PageState
  readonly difference: TextDifference
}

interface OpenedPdf {
  readonly document: PDFDocumentProxy
  readonly loadingTask: PDFDocumentLoadingTask
}

interface RenderedPage {
  readonly canvas: HTMLCanvasElement
  readonly width: number
  readonly height: number
  readonly viewport: PageViewport
}

interface DecodedRaster {
  readonly source: CanvasImageSource
  readonly width: number
  readonly height: number
  readonly close: () => void
}

const extensionOf = (name: string): string => {
  const index = name.lastIndexOf(".")
  return index === -1 ? "" : name.slice(index + 1).toLowerCase()
}

const ensureExtension = (name: string, extension: string): string => {
  const cleaned = name.trim().replace(/[/\\]+/g, "-")
  const candidate = cleaned.length > 0 ? cleaned : `output.${extension}`
  return candidate.toLowerCase().endsWith(`.${extension}`) ? candidate : `${candidate}.${extension}`
}

const outputNameFor = (input: ToolRunInput, fallback: string, extension = "pdf"): string => {
  const requested = optionString(input, "outputName", "").trim()
  return ensureExtension(requested.length > 0 ? requested : fallback, extension)
}

const pdfFile = (name: string, bytes: Uint8Array): File =>
  makeFile(name, PDF_MIME, [Uint8Array.from(bytes)])

const isPdfFile = (file: File): boolean =>
  file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")

const requirePdfFile = (file: File): File => {
  if (!isPdfFile(file)) {
    fail(`${file.name} is not a PDF. Stage a PDF file and try again.`)
  }
  return file
}

const imageMimeOf = (file: File): string => {
  const declared = file.type.toLowerCase()
  if (declared === "image/jpg") return "image/jpeg"
  if (declared.startsWith("image/")) return declared
  return IMAGE_MIME_BY_EXTENSION[extensionOf(file.name)] ?? ""
}

const isImageFile = (file: File): boolean => imageMimeOf(file).startsWith("image/")

const requireImageFile = (file: File): File => {
  if (!isImageFile(file)) {
    fail(`${file.name} is not an image this tool can read. Choose a PNG, JPEG, WebP, GIF, BMP, or SVG.`)
  }
  return file
}

const parseHex = (value: string): RgbValue | undefined => {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return undefined
  const full =
    digits.length === 3
      ? digits
          .split("")
          .map((digit) => `${digit}${digit}`)
          .join("")
      : digits
  return {
    r: Number.parseInt(full.slice(0, 2), 16),
    g: Number.parseInt(full.slice(2, 4), 16),
    b: Number.parseInt(full.slice(4, 6), 16),
  }
}

const hexColor = (value: string, fallback: string): RgbValue =>
  parseHex(value) ?? parseHex(fallback) ?? { r: 0, g: 0, b: 0 }

const loadPdf = async (file: File): Promise<PdfLibDocument> => {
  const { PDFDocument } = await import("pdf-lib")
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.byteLength === 0) fail(`${file.name} is empty.`)
  try {
    return await PDFDocument.load(bytes, { updateMetadata: false })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ""
    if (message.toLowerCase().includes("encrypted")) {
      return fail(`${file.name} is password-protected. Save an unlocked copy and try again.`)
    }
    return fail(`${file.name} could not be opened as a PDF. Try another file or repair this one first.`)
  }
}

let pdfjsModule: Promise<typeof import("pdfjs-dist")> | undefined

const loadPdfJs = (): Promise<typeof import("pdfjs-dist")> => {
  pdfjsModule ??= (async () => {
    const pdfjs = await import("pdfjs-dist")
    if (pdfjs.GlobalWorkerOptions.workerSrc.length === 0) {
      pdfjs.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.mjs",
        import.meta.url,
      ).toString()
    }
    return pdfjs
  })()
  return pdfjsModule
}

const openPdf = async (file: File): Promise<OpenedPdf> => {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes.byteLength === 0) fail(`${file.name} is empty.`)
  const pdfjs = await loadPdfJs()
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    disableWorkerRendering: true,
    useSystemFonts: true,
  })
  try {
    const document = await loadingTask.promise
    return { document, loadingTask }
  } catch (cause) {
    await loadingTask.destroy().catch(() => undefined)
    const message = cause instanceof Error ? cause.message : ""
    if (message.toLowerCase().includes("password")) {
      return fail(`${file.name} is password-protected. Save an unlocked copy and try again.`)
    }
    return fail(`Could not read ${file.name} for rendering. Try another PDF or repair this one first.`)
  }
}

const closePdf = async (opened: OpenedPdf | undefined): Promise<void> => {
  if (opened === undefined) return
  await opened.loadingTask.destroy().catch(() => undefined)
}

const savePdf = async (document: PdfLibDocument): Promise<Uint8Array> => {
  try {
    return await document.save({ useObjectStreams: true, addDefaultPage: false })
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : "The PDF could not be written."
    return fail(`Could not write the PDF. ${message}`)
  }
}

const clearDocumentInfo = (document: PdfLibDocument): void => {
  document.setTitle("")
  document.setAuthor("")
  document.setSubject("")
  document.setKeywords([])
  document.setCreator("")
  document.setProducer("")
}

const guardRender = (width: number, height: number, label: string, dpi: number): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    fail(`${label} has no drawable area.`)
  }
  if (width > MAX_RENDER_SIDE || height > MAX_RENDER_SIDE || width * height > MAX_RENDER_PIXELS) {
    fail(
      `${label} at ${Math.round(dpi)} DPI would be ${Math.round(width).toLocaleString()} × ${Math.round(height).toLocaleString()} pixels. Choose a lower DPI.`,
    )
  }
}

const guardImage = (width: number, height: number, name: string): void => {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) {
    fail(`${name} has no visible pixels.`)
  }
  if (width > MAX_RENDER_SIDE || height > MAX_RENDER_SIDE || width * height > MAX_RENDER_PIXELS) {
    fail(
      `${name} is ${Math.round(width).toLocaleString()} × ${Math.round(height).toLocaleString()} pixels. Resize it below ${MAX_RENDER_SIDE.toLocaleString()} px per side first.`,
    )
  }
}

const createCanvas = (width: number, height: number): HTMLCanvasElement => {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  return canvas
}

const context2d = (canvas: HTMLCanvasElement, readFrequently = false): CanvasRenderingContext2D => {
  const context = canvas.getContext(
    "2d",
    readFrequently ? { willReadFrequently: true } : undefined,
  ) as CanvasRenderingContext2D | null
  if (context === null) return fail("Canvas 2D is unavailable in this browser.")
  return context
}

const canvasBlob = (canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob === null) {
          reject(
            new Error(
              "The browser could not encode this page. Try a smaller DPI or a different format.",
            ),
          )
          return
        }
        resolve(blob)
      },
      mime,
      quality,
    )
  })

const canvasBytes = async (
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Uint8Array> => {
  const blob = await canvasBlob(canvas, mime, quality)
  if (blob.type.length > 0 && blob.type !== mime) {
    fail(`This browser encoded ${mime} as ${blob.type}. Try a different output format.`)
  }
  return new Uint8Array(await blob.arrayBuffer())
}

const renderPage = async (
  document: PDFDocumentProxy,
  pageNumber: number,
  dpi: number,
): Promise<RenderedPage> => {
  const page = await document.getPage(pageNumber)
  try {
    const viewport = page.getViewport({ scale: dpi / 72 })
    const width = Math.max(1, Math.ceil(viewport.width))
    const height = Math.max(1, Math.ceil(viewport.height))
    guardRender(width, height, `Page ${pageNumber}`, dpi)
    const canvas = createCanvas(width, height)
    if (canvas.getContext("2d") === null) fail("Canvas 2D is unavailable in this browser.")
    const task = page.render({ canvas, viewport, background: "#FFFFFF" })
    await task.promise
    return { canvas, width, height, viewport }
  } finally {
    page.cleanup()
  }
}

const rangeTokens = (spec: string): string[] => {
  const normalized = spec.replace(/\band\b/gi, ",")
  return normalized
    .split(/[,;\n]+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0)
}

const validatePage = (page: number, pageCount: number): void => {
  if (!Number.isInteger(page) || page < 1 || page > pageCount) {
    fail(`Page ${page} is outside this ${pageCount}-page PDF.`)
  }
}

const resolveRangeToken = (token: string, pageCount: number): number[] => {
  const value = token.toLowerCase()
  if (value === "all") return Array.from({ length: pageCount }, (_, index) => index)
  if (value === "odd") {
    return Array.from({ length: pageCount }, (_, index) => index).filter((index) => (index + 1) % 2 === 1)
  }
  if (value === "even") {
    return Array.from({ length: pageCount }, (_, index) => index).filter((index) => (index + 1) % 2 === 0)
  }
  const single = /^(\d+)$/.exec(value)
  if (single !== null) {
    const page = Number.parseInt(single[1] ?? "0", 10)
    validatePage(page, pageCount)
    return [page - 1]
  }
  const range = /^(\d+)\s*-\s*(\d+)$/.exec(value)
  if (range !== null) {
    const start = Number.parseInt(range[1] ?? "0", 10)
    const end = Number.parseInt(range[2] ?? "0", 10)
    if (start > end) fail(`Page range “${token}” runs backwards. Write ${end}-${start}.`)
    validatePage(start, pageCount)
    validatePage(end, pageCount)
    return Array.from({ length: end - start + 1 }, (_, offset) => start - 1 + offset)
  }
  return fail(`“${token}” is not a page or range. Use 1, 3-5, odd, even, or all.`)
}

const parseRangeGroups = (spec: string, pageCount: number): number[][] => {
  const tokens = rangeTokens(spec)
  if (tokens.length === 0) fail("Add at least one page or range.")
  return tokens.map((token) => resolveRangeToken(token, pageCount))
}

const parsePageList = (spec: string, pageCount: number, allWhenBlank: boolean): number[] => {
  const trimmed = spec.trim()
  if (trimmed.length === 0) {
    if (allWhenBlank) return Array.from({ length: pageCount }, (_, index) => index)
    fail("Add at least one page or range.")
  }
  const pages: number[] = []
  for (const group of parseRangeGroups(trimmed, pageCount)) {
    for (const page of group) {
      if (!pages.includes(page)) pages.push(page)
    }
  }
  return pages
}

const parsePageOrder = (spec: string, pageCount: number): number[] => {
  const tokens = rangeTokens(spec)
  if (tokens.length === 0) fail("Enter the pages to keep, in order.")
  const pages: number[] = []
  for (const token of tokens) {
    pages.push(...resolveRangeToken(token, pageCount))
  }
  return pages
}

const pageSlug = (pages: ReadonlyArray<number>): string => {
  if (pages.length === 0) return "pages-none"
  const first = pages[0] ?? 0
  if (pages.length === 1) return `page-${first + 1}`
  const last = pages[pages.length - 1] ?? first
  const contiguous = pages.every((page, index) => page === first + index)
  return contiguous
    ? `pages-${first + 1}-${last + 1}`
    : `pages-${pages.map((page) => page + 1).join("-")}`
}

const pageLabel = (pages: ReadonlyArray<number>): string => {
  if (pages.length === 0) return "no pages"
  const first = pages[0] ?? 0
  if (pages.length === 1) return `page ${first + 1}`
  const last = pages[pages.length - 1] ?? first
  const contiguous = pages.every((page, index) => page === first + index)
  return contiguous
    ? `pages ${first + 1}-${last + 1}`
    : `pages ${pages.map((page) => page + 1).join(", ")}`
}

const uniqueName = (candidate: string, used: Set<string>, extension: string): string => {
  if (!used.has(candidate)) {
    used.add(candidate)
    return candidate
  }
  let counter = 2
  while (true) {
    const next = withSuffix(candidate, `-${counter}`, extension)
    if (!used.has(next)) {
      used.add(next)
      return next
    }
    counter += 1
  }
}

const numberAt = (values: ReadonlyArray<number>, index: number, fallback: number): number =>
  values[index] ?? fallback

const textItemOf = (value: unknown): PdfTextItem | undefined => {
  if (typeof value !== "object" || value === null) return undefined
  const record = value as Readonly<Record<string, unknown>>
  const str = record["str"]
  const width = record["width"]
  const height = record["height"]
  const rawTransform = record["transform"]
  if (
    typeof str !== "string" ||
    typeof width !== "number" ||
    !Number.isFinite(width) ||
    typeof height !== "number" ||
    !Number.isFinite(height) ||
    !Array.isArray(rawTransform)
  ) {
    return undefined
  }
  const transform: number[] = []
  for (const entry of rawTransform as ReadonlyArray<unknown>) {
    if (typeof entry !== "number" || !Number.isFinite(entry)) return undefined
    transform.push(entry)
  }
  return { str, hasEOL: record["hasEOL"] === true, transform, width, height }
}

const pageTextItems = async (page: PDFPageProxy): Promise<PdfTextItem[]> => {
  const content = await page.getTextContent()
  const items: PdfTextItem[] = []
  for (const raw of content.items) {
    const item = textItemOf(raw)
    if (item !== undefined) items.push(item)
  }
  return items
}

const textOfItems = (items: ReadonlyArray<PdfTextItem>): string => {
  let text = ""
  for (const item of items) {
    text += item.str
    if (item.hasEOL) text += "\n"
  }
  return text
}

const extractPageText = async (document: PDFDocumentProxy): Promise<ReadonlyArray<ExtractedPage>> => {
  const pages: ExtractedPage[] = []
  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
    const page = await document.getPage(pageNumber)
    try {
      const items = await pageTextItems(page)
      pages.push({ text: textOfItems(items), itemCount: items.length })
    } finally {
      page.cleanup()
    }
  }
  return pages
}

const normalizedLines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 0)

const diffLines = (before: string, after: string): TextDifference => {
  const beforeSet = new Set(normalizedLines(before))
  const afterSet = new Set(normalizedLines(after))
  return {
    added: [...afterSet].filter((line) => !beforeSet.has(line)),
    removed: [...beforeSet].filter((line) => !afterSet.has(line)),
  }
}

const comparePageStatuses = (
  first: ReadonlyArray<ExtractedPage>,
  second: ReadonlyArray<ExtractedPage>,
): ReadonlyArray<PageStatus> => {
  const pageCount = Math.max(first.length, second.length)
  const statuses: PageStatus[] = []
  for (let index = 0; index < pageCount; index += 1) {
    const firstPage = first[index]
    const secondPage = second[index]
    if (firstPage === undefined) {
      statuses.push({ page: index + 1, state: "added", difference: { added: [], removed: [] } })
      continue
    }
    if (secondPage === undefined) {
      statuses.push({ page: index + 1, state: "removed", difference: { added: [], removed: [] } })
      continue
    }
    if (firstPage.itemCount === 0 && secondPage.itemCount === 0) {
      statuses.push({ page: index + 1, state: "no-text", difference: { added: [], removed: [] } })
      continue
    }
    const firstLines = normalizedLines(firstPage.text)
    const secondLines = normalizedLines(secondPage.text)
    const same =
      firstLines.length === secondLines.length &&
      firstLines.every((line, lineIndex) => line === secondLines[lineIndex])
    statuses.push({
      page: index + 1,
      state: same ? "same" : "changed",
      difference: same ? { added: [], removed: [] } : diffLines(firstPage.text, secondPage.text),
    })
  }
  return statuses
}

const isWordCharacter = (character: string | undefined): boolean =>
  character !== undefined && /[\p{L}\p{N}_]/u.test(character)

const textBoxOf = (item: PdfTextItem): PdfBox => {
  const a = numberAt(item.transform, 0, 1)
  const b = numberAt(item.transform, 1, 0)
  const c = numberAt(item.transform, 2, 0)
  const d = numberAt(item.transform, 3, 1)
  const e = numberAt(item.transform, 4, 0)
  const f = numberAt(item.transform, 5, 0)
  const width = item.width
  const height = item.height
  const points = [
    { x: e, y: f },
    { x: a * width + e, y: b * width + f },
    { x: c * height + e, y: d * height + f },
    { x: a * width + c * height + e, y: b * width + d * height + f },
  ]
  const xs = points.map((point) => point.x)
  const ys = points.map((point) => point.y)
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const maxX = Math.max(...xs)
  const maxY = Math.max(...ys)
  return {
    x: minX,
    y: minY,
    width: Math.max(maxX - minX, 0.5),
    height: Math.max(maxY - minY, 0.5),
  }
}

const findTextBoxes = (
  items: ReadonlyArray<PdfTextItem>,
  search: string,
  matchCase: boolean,
  wholeWord: boolean,
): { readonly boxes: ReadonlyArray<PdfBox>; readonly matchCount: number } => {
  if (items.length === 0) return { boxes: [], matchCount: 0 }
  const parts: Array<{ readonly index: number; readonly text: string }> = []
  items.forEach((item, index) => {
    const text = item.str.replace(/\s+/g, " ").trim()
    if (text.length > 0) parts.push({ index, text })
  })
  if (parts.length === 0) return { boxes: [], matchCount: 0 }
  const joined = parts.map((part) => part.text).join(" ")
  const haystack = matchCase ? joined : joined.toLowerCase()
  const needle = (matchCase ? search : search.toLowerCase()).replace(/\s+/g, " ").trim()
  if (needle.length === 0) return { boxes: [], matchCount: 0 }
  const starts: number[] = []
  let cursor = 0
  for (const part of parts) {
    starts.push(cursor)
    cursor += part.text.length + 1
  }
  const indexes = new Set<number>()
  let matchCount = 0
  let from = 0
  while (from <= haystack.length - needle.length) {
    const found = haystack.indexOf(needle, from)
    if (found === -1) break
    const end = found + needle.length
    const wholeWordMatch =
      !wholeWord || (!isWordCharacter(haystack[found - 1]) && !isWordCharacter(haystack[end]))
    if (wholeWordMatch) {
      matchCount += 1
      for (let partIndex = 0; partIndex < parts.length; partIndex += 1) {
        const part = parts[partIndex]
        if (part === undefined) continue
        const start = starts[partIndex] ?? 0
        if (start < end && start + part.text.length > found) indexes.add(part.index)
      }
    }
    from = found + Math.max(1, needle.length)
  }
  const boxes: PdfBox[] = []
  for (const index of indexes) {
    const item = items[index]
    if (item !== undefined) boxes.push(textBoxOf(item))
  }
  return { boxes, matchCount }
}

const canvasBoxOf = (box: PdfBox, viewport: PageViewport, padding: number): PdfBox => {
  const corners = [
    viewport.convertToViewportPoint(box.x, box.y) as ReadonlyArray<number>,
    viewport.convertToViewportPoint(box.x + box.width, box.y) as ReadonlyArray<number>,
    viewport.convertToViewportPoint(box.x, box.y + box.height) as ReadonlyArray<number>,
    viewport.convertToViewportPoint(box.x + box.width, box.y + box.height) as ReadonlyArray<number>,
  ]
  const xs = corners.map((corner) => corner[0] ?? 0)
  const ys = corners.map((corner) => corner[1] ?? 0)
  const minX = Math.min(...xs) - padding
  const minY = Math.min(...ys) - padding
  const maxX = Math.max(...xs) + padding
  const maxY = Math.max(...ys) + padding
  return {
    x: minX,
    y: minY,
    width: Math.max(maxX - minX, 1),
    height: Math.max(maxY - minY, 1),
  }
}

const wrapText = (font: PDFFont, text: string, size: number, maxWidth: number): string[] => {
  const words = text.split(/\s+/).filter((word) => word.length > 0)
  if (words.length === 0) return [""]
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    const candidate = current.length === 0 ? word : `${current} ${word}`
    if (current.length > 0 && font.widthOfTextAtSize(candidate, size) > maxWidth) {
      lines.push(current)
      current = word
    } else {
      current = candidate
    }
  }
  if (current.length > 0) lines.push(current)
  return lines
}

const addReportPages = async (
  document: PdfLibDocument,
  title: string,
  lines: ReadonlyArray<string>,
): Promise<void> => {
  const { StandardFonts, rgb } = await import("pdf-lib")
  const font = await document.embedFont(StandardFonts.Helvetica)
  const bold = await document.embedFont(StandardFonts.HelveticaBold)
  const width = 595.28
  const height = 841.89
  const margin = 54
  const bodySize = 10
  const lineHeight = 14
  const ink = rgb(0.13, 0.11, 0.09)
  let page = document.addPage([width, height])
  let y = height - margin
  page.drawText(title, { x: margin, y, size: 18, font: bold, color: ink })
  y -= 28
  for (const rawLine of lines) {
    if (rawLine.length === 0) {
      y -= lineHeight
      continue
    }
    for (const line of wrapText(font, rawLine, bodySize, width - margin * 2)) {
      if (y < margin) {
        page = document.addPage([width, height])
        y = height - margin
      }
      page.drawText(line, { x: margin, y, size: bodySize, font, color: ink })
      y -= lineHeight
    }
  }
}

const drawPlaceholder = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
): void => {
  context.fillStyle = "#EDE6D8"
  context.fillRect(x, y, width, height)
  context.fillStyle = "#5C554A"
  const size = Math.max(12, Math.min(26, Math.round(width / 22)))
  context.font = `600 ${size}px "Public Sans", system-ui, sans-serif`
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.fillText(label, x + width / 2, y + height / 2)
  context.textAlign = "start"
  context.textBaseline = "alphabetic"
}

const comparisonCanvas = (
  first: RenderedPage | undefined,
  second: RenderedPage | undefined,
  mode: "side-by-side" | "difference",
  gap: number,
): { readonly canvas: HTMLCanvasElement; readonly width: number; readonly height: number } => {
  if (mode === "side-by-side") {
    const leftWidth = first?.width ?? second?.width ?? 600
    const rightWidth = second?.width ?? first?.width ?? 600
    const height = Math.max(first?.height ?? 0, second?.height ?? 0, 1)
    const canvas = createCanvas(leftWidth + gap + rightWidth, height)
    const context = context2d(canvas)
    context.fillStyle = "#FFFFFF"
    context.fillRect(0, 0, canvas.width, canvas.height)
    if (first !== undefined) {
      context.drawImage(first.canvas, 0, 0)
    } else {
      drawPlaceholder(context, 0, 0, leftWidth, height, "Not in the first PDF")
    }
    if (second !== undefined) {
      context.drawImage(second.canvas, leftWidth + gap, 0)
    } else {
      drawPlaceholder(context, leftWidth + gap, 0, rightWidth, height, "Not in the second PDF")
    }
    return { canvas, width: canvas.width, height: canvas.height }
  }
  const width = Math.max(first?.width ?? 0, second?.width ?? 0, 1)
  const height = Math.max(first?.height ?? 0, second?.height ?? 0, 1)
  const canvas = createCanvas(width, height)
  if (first === undefined || second === undefined) {
    const context = context2d(canvas)
    context.fillStyle = "#FFFFFF"
    context.fillRect(0, 0, width, height)
    const existing = first ?? second
    if (existing !== undefined) context.drawImage(existing.canvas, 0, 0, width, height)
    context.fillStyle = "rgba(228, 87, 46, 0.25)"
    context.fillRect(0, 0, width, height)
    drawPlaceholder(context, 0, 0, width, height, "This page is not in both PDFs")
    return { canvas, width, height }
  }
  const firstCanvas = createCanvas(width, height)
  const firstContext = context2d(firstCanvas)
  firstContext.drawImage(first.canvas, 0, 0, width, height)
  const secondCanvas = createCanvas(width, height)
  const secondContext = context2d(secondCanvas)
  secondContext.drawImage(second.canvas, 0, 0, width, height)
  const firstData = firstContext.getImageData(0, 0, width, height).data
  const secondData = secondContext.getImageData(0, 0, width, height).data
  const difference = new Uint8ClampedArray(firstData.length)
  for (let index = 0; index < firstData.length; index += 4) {
    const dr = Math.abs((firstData[index] ?? 0) - (secondData[index] ?? 0))
    const dg = Math.abs((firstData[index + 1] ?? 0) - (secondData[index + 1] ?? 0))
    const db = Math.abs((firstData[index + 2] ?? 0) - (secondData[index + 2] ?? 0))
    difference[index] = Math.min(255, dr * 3)
    difference[index + 1] = Math.min(255, dg * 3)
    difference[index + 2] = Math.min(255, db * 3)
    difference[index + 3] = 255
  }
  context2d(canvas).putImageData(new ImageData(difference, width, height), 0, 0)
  return { canvas, width, height }
}

const decodeRaster = async (file: File): Promise<DecodedRaster> => {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file)
      if (bitmap.width > 0 && bitmap.height > 0) {
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          close: () => bitmap.close(),
        }
      }
      bitmap.close()
    } catch {
      // SVG and a few older containers decode through an <img> instead.
    }
  }
  const url = URL.createObjectURL(file)
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = "async"
    image.onload = () => {
      const width = image.naturalWidth || image.width
      const height = image.naturalHeight || image.height
      if (width < 1 || height < 1) {
        URL.revokeObjectURL(url)
        reject(new Error(`${file.name} has no visible pixels.`))
        return
      }
      resolve({ source: image, width, height, close: () => URL.revokeObjectURL(url) })
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error(`${file.name} could not be decoded as an image.`))
    }
    image.src = url
  })
}

const rasterBytes = async (file: File): Promise<{ bytes: Uint8Array; width: number; height: number }> => {
  const decoded = await decodeRaster(file)
  try {
    guardImage(decoded.width, decoded.height, file.name)
    const canvas = createCanvas(decoded.width, decoded.height)
    context2d(canvas).drawImage(decoded.source, 0, 0, decoded.width, decoded.height)
    return {
      bytes: await canvasBytes(canvas, PNG_MIME),
      width: decoded.width,
      height: decoded.height,
    }
  } finally {
    decoded.close()
  }
}

const embedImage = async (
  document: PdfLibDocument,
  file: File,
): Promise<{ readonly image: PDFImage; readonly width: number; readonly height: number }> => {
  const mime = imageMimeOf(file)
  if (mime === "image/jpeg") {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const image = await document.embedJpg(bytes)
    return { image, width: image.width, height: image.height }
  }
  if (mime === "image/png") {
    const bytes = new Uint8Array(await file.arrayBuffer())
    const image = await document.embedPng(bytes)
    return { image, width: image.width, height: image.height }
  }
  const raster = await rasterBytes(file)
  const image = await document.embedPng(raster.bytes)
  return { image, width: raster.width, height: raster.height }
}

const pdfMerge = defineTool(
  "pdf-merge",
  async (input) => {
    const files = requireFiles(input, "Stage at least one PDF to merge.")
    const { PDFDocument } = await import("pdf-lib")
    const output = await PDFDocument.create()
    const details: string[] = []
    let totalPages = 0
    for (const file of files) {
      const source = await loadPdf(requirePdfFile(file))
      const copied = await output.copyPages(source, source.getPageIndices())
      for (const page of copied) output.addPage(page)
      totalPages += copied.length
      details.push(`${file.name} (${copied.length} page${copied.length === 1 ? "" : "s"})`)
    }
    const name = outputNameFor(input, "merged.pdf", "pdf")
    const bytes = await savePdf(output)
    const text = [
      files.length === 1
        ? `Only one PDF was staged, so its pages were copied into ${name}.`
        : `Merged ${files.length} PDFs into ${name}.`,
      details.join(" + "),
      `${totalPages} pages · ${formatBytes(bytes.length)}`,
    ].join("\n")
    return { files: [pdfFile(name, bytes)], text }
  },
  "Merged",
)

const pdfSplit = defineTool(
  "pdf-split",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to split."))
    const source = await loadPdf(file)
    const { PDFDocument } = await import("pdf-lib")
    const pageCount = source.getPageCount()
    const mode = optionString(input, "mode", "ranges")
    let groups: number[][]
    if (mode === "each") {
      groups = source.getPageIndices().map((index) => [index])
    } else if (mode === "chunks") {
      const size = Math.max(1, Math.floor(optionNumber(input, "chunkSize", 2)))
      groups = []
      for (let start = 0; start < pageCount; start += size) {
        groups.push(
          Array.from({ length: Math.min(size, pageCount - start) }, (_, offset) => start + offset),
        )
      }
    } else {
      groups = parseRangeGroups(optionString(input, "ranges", "1-2, 3"), pageCount)
    }
    if (groups.length === 0) fail("Add at least one page range.")
    if (groups.length > 200) {
      fail(`That would create ${groups.length} PDFs. Split fewer ranges at once.`)
    }
    const base = baseName(file.name) || "document"
    const used = new Set<string>()
    const outputs: File[] = []
    const summaries: string[] = []
    for (const pages of groups) {
      if (pages.length === 0) continue
      const document = await PDFDocument.create()
      const copied = await document.copyPages(source, pages)
      for (const page of copied) document.addPage(page)
      const name = uniqueName(`${base}-${pageSlug(pages)}.pdf`, used, "pdf")
      const bytes = await savePdf(document)
      outputs.push(pdfFile(name, bytes))
      summaries.push(
        `${name} — ${pageLabel(pages)} (${pages.length} page${pages.length === 1 ? "" : "s"})`,
      )
    }
    if (outputs.length === 0) fail("No pages matched those ranges.")
    const lines = [
      `Split ${file.name} (${pageCount} pages) into ${outputs.length} PDF${outputs.length === 1 ? "" : "s"}:`,
      ...summaries.slice(0, 24).map((line) => `- ${line}`),
    ]
    if (summaries.length > 24) lines.push(`… and ${summaries.length - 24} more.`)
    return { files: outputs, text: lines.join("\n") }
  },
  "Split",
)

const pdfCompress = defineTool(
  "pdf-compress",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to compress."))
    const document = await loadPdf(file)
    const level = optionString(input, "level", "balanced")
    if (level === "smallest") clearDocumentInfo(document)
    const compressed = await savePdf(document)
    const name = outputNameFor(input, withSuffix(file.name, "-compressed", "pdf"), "pdf")
    const change = file.size > 0 ? (1 - compressed.length / file.size) * 100 : 0
    const changeText =
      Math.abs(change) < 0.5
        ? "about the same size"
        : change > 0
          ? `${Math.round(change)}% smaller`
          : `${Math.round(Math.abs(change))}% larger`
    return {
      files: [pdfFile(name, compressed)],
      text: [
        `Compressed ${file.name}: ${formatBytes(file.size)} → ${formatBytes(compressed.length)} (${changeText}).`,
        level === "smallest"
          ? "Document info was removed."
          : "Document info was kept.",
        "Text stays selectable. Images are not recompressed; this pass tightens the file structure.",
        ...(change < 0
          ? ["This PDF was already lean, so the export is larger. Keep the original if size is what matters."]
          : []),
      ].join("\n"),
    }
  },
  "Compressed",
)

const pdfOrganizer = defineTool(
  "pdf-organizer",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to organize."))
    const source = await loadPdf(file)
    const pageCount = source.getPageCount()
    const order = parsePageOrder(optionString(input, "order", "1, 3, 2"), pageCount)
    if (order.length === 0) fail("Keep at least one page.")
    const { PDFDocument } = await import("pdf-lib")
    const output = await PDFDocument.create()
    const copied = await output.copyPages(source, order)
    for (const page of copied) output.addPage(page)
    const name = outputNameFor(input, "organized.pdf", "pdf")
    const bytes = await savePdf(output)
    const kept = new Set(order)
    const removed = source.getPageIndices().filter((index) => !kept.has(index))
    return {
      files: [pdfFile(name, bytes)],
      text: [
        `Reordered ${pageCount} pages into ${order.length} pages: ${order.map((page) => page + 1).join(", ")}.`,
        removed.length > 0
          ? `Removed pages: ${removed.map((page) => page + 1).join(", ")}.`
          : "No pages were removed.",
        ...(order.length !== kept.size ? ["Some pages appear more than once."] : []),
        `Saved ${name} (${formatBytes(bytes.length)}).`,
      ].join("\n"),
    }
  },
  "Reordered",
)

const pdfSign = defineTool(
  "pdf-sign",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to sign."))
    const signature = optionString(input, "signature", "").replace(/\s+/g, " ").trim()
    if (signature.length === 0) fail("Type a signature first.")
    const document = await loadPdf(file)
    const { StandardFonts, rgb } = await import("pdf-lib")
    const style = optionString(input, "style", "italic")
    const font = await document.embedFont(
      style === "print" ? StandardFonts.Helvetica : StandardFonts.TimesRomanItalic,
    )
    const smallFont = await document.embedFont(StandardFonts.Helvetica)
    const color = hexColor(optionString(input, "color", "#1F3A68"), "#1F3A68")
    const ink = rgb(color.r / 255, color.g / 255, color.b / 255)
    const pageCount = document.getPageCount()
    const requestedPage = Math.trunc(optionNumber(input, "page", 1))
    const pageNumber = requestedPage < 0 ? pageCount + requestedPage + 1 : requestedPage
    if (pageNumber < 1 || pageNumber > pageCount) {
      fail(`Page ${requestedPage} is outside this ${pageCount}-page PDF.`)
    }
    const page = document.getPage(pageNumber - 1)
    const { width, height } = page.getSize()
    const margin = 48
    const maxWidth = Math.max(1, width - margin * 2)
    let size = clamp(optionNumber(input, "size", 28), 8, 72)
    let textWidth = font.widthOfTextAtSize(signature, size)
    if (textWidth > maxWidth) {
      size = Math.max(6, size * (maxWidth / textWidth))
      textWidth = font.widthOfTextAtSize(signature, size)
    }
    const position = optionString(input, "position", "bottom-right")
    const lineWidth = Math.min(maxWidth, Math.max(textWidth + 32, 180))
    const lineOffset = 18
    const top = position.startsWith("top")
    const lineY =
      position === "center" ? height / 2 - lineOffset : top ? height - margin - lineOffset : margin + lineOffset
    const lineX = position.endsWith("left")
      ? margin
      : position.endsWith("right")
        ? width - margin - lineWidth
        : (width - lineWidth) / 2
    const textX = lineX + (lineWidth - textWidth) / 2
    page.drawText(signature, { x: textX, y: lineY + 8, size, font, color: ink })
    if (optionBoolean(input, "line", true)) {
      page.drawLine({
        start: { x: lineX, y: lineY },
        end: { x: lineX + lineWidth, y: lineY },
        thickness: 0.8,
        color: ink,
      })
    }
    if (optionBoolean(input, "includeDate", false)) {
      const date = new Date().toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
      page.drawText(date, { x: textX, y: lineY - 12, size: 9, font: smallFont, color: ink })
    }
    const name = outputNameFor(input, "signed.pdf", "pdf")
    const bytes = await savePdf(document)
    return {
      files: [pdfFile(name, bytes)],
      text: [
        `Signed page ${pageNumber} of ${pageCount} at ${position.replace("-", " ")} with “${signature}”.`,
        "This is a visual signature, not a cryptographic certificate signature.",
        `Saved ${name} (${formatBytes(bytes.length)}).`,
      ].join("\n"),
    }
  },
  "Signed",
)

const pdfRedact = defineTool(
  "pdf-redact",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to redact."))
    const search = optionString(input, "search", "").trim()
    if (search.length === 0) fail("Type the text to redact.")
    const matchCase = optionBoolean(input, "matchCase", false)
    const wholeWord = optionBoolean(input, "wholeWord", false)
    const dpi = clamp(optionNumber(input, "dpi", 150), 72, 400)
    const padding = clamp(optionNumber(input, "padding", 2), 0, 24)
    const { PDFDocument } = await import("pdf-lib")
    const source = await loadPdf(file)
    const opened = await openPdf(file)
    try {
      const pageCount = source.getPageCount()
      const selected = new Set(parsePageList(optionString(input, "pages", "all"), pageCount, true))
      const output = await PDFDocument.create()
      const matchedPages: number[] = []
      let matchCount = 0
      let textPages = 0
      for (let index = 0; index < pageCount; index += 1) {
        if (!selected.has(index)) {
          const copied = await output.copyPages(source, [index])
          const page = copied[0]
          if (page !== undefined) output.addPage(page)
          continue
        }
        const page = await opened.document.getPage(index + 1)
        let items: PdfTextItem[] = []
        try {
          items = await pageTextItems(page)
        } finally {
          page.cleanup()
        }
        if (items.length > 0) textPages += 1
        const matches = findTextBoxes(items, search, matchCase, wholeWord)
        if (matches.matchCount === 0) {
          const copied = await output.copyPages(source, [index])
          const copiedPage = copied[0]
          if (copiedPage !== undefined) output.addPage(copiedPage)
          continue
        }
        const rendered = await renderPage(opened.document, index + 1, dpi)
        const context = context2d(rendered.canvas)
        context.fillStyle = "#000000"
        const paddingPixels = (padding * dpi) / 72
        for (const box of matches.boxes) {
          if (box.width <= 0 || box.height <= 0) continue
          const canvasBox = canvasBoxOf(box, rendered.viewport, paddingPixels)
          context.fillRect(canvasBox.x, canvasBox.y, canvasBox.width, canvasBox.height)
        }
        const png = await canvasBytes(rendered.canvas, PNG_MIME)
        const image = await output.embedPng(png)
        const width = (rendered.width * 72) / dpi
        const height = (rendered.height * 72) / dpi
        const outPage = output.addPage([width, height])
        outPage.drawImage(image, { x: 0, y: 0, width, height })
        matchedPages.push(index + 1)
        matchCount += matches.matchCount
      }
      if (matchedPages.length === 0) {
        if (textPages === 0) {
          fail(
            "This PDF has no text layer to search. Redaction needs selectable text; image-only scans need OCR first.",
          )
        }
        fail(
          `No matches for “${search}” on the selected pages. Check the spelling or turn off whole-word matching.`,
        )
      }
      const name = outputNameFor(input, withSuffix(file.name, "-redacted", "pdf"), "pdf")
      const bytes = await savePdf(output)
      const unaffected = pageCount - matchedPages.length
      return {
        files: [pdfFile(name, bytes)],
        text: [
          `Redacted ${matchCount} match${matchCount === 1 ? "" : "es"} for “${search}” on page${matchedPages.length === 1 ? "" : "s"} ${matchedPages.join(", ")} of ${file.name}.`,
          `Flattened ${matchedPages.length} page${matchedPages.length === 1 ? "" : "s"} so the hidden text is gone; ${unaffected} page${unaffected === 1 ? "" : "s"} kept their selectable text.`,
          `Saved ${name} (${formatBytes(bytes.length)}).`,
        ].join("\n"),
      }
    } finally {
      await closePdf(opened)
    }
  },
  "Redacted",
)

const pdfWatermark = defineTool(
  "pdf-watermark",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to stamp."))
    const text = optionString(input, "text", "").replace(/\s+/g, " ").trim()
    if (text.length === 0) fail("Add watermark text first.")
    const document = await loadPdf(file)
    const { StandardFonts, degrees, rgb } = await import("pdf-lib")
    const font = await document.embedFont(StandardFonts.HelveticaBold)
    const color = hexColor(optionString(input, "color", "#B23A2E"), "#B23A2E")
    const ink = rgb(color.r / 255, color.g / 255, color.b / 255)
    const opacity = clamp(optionNumber(input, "opacity", 20), 1, 100) / 100
    const angle = clamp(optionNumber(input, "angle", 45), -90, 90)
    const requestedSize = clamp(optionNumber(input, "size", 64), 8, 300)
    const radians = (angle * Math.PI) / 180
    const pages = document.getPages()
    let fitted = 0
    for (const page of pages) {
      const { width, height } = page.getSize()
      let size = requestedSize
      let textWidth = font.widthOfTextAtSize(text, size)
      let textHeight = font.heightAtSize(size)
      while (size > 8) {
        const boxWidth =
          Math.abs(textWidth * Math.cos(radians)) + Math.abs(textHeight * Math.sin(radians))
        const boxHeight =
          Math.abs(textWidth * Math.sin(radians)) + Math.abs(textHeight * Math.cos(radians))
        if (boxWidth <= width * 0.9 && boxHeight <= height * 0.9) break
        size *= 0.92
        textWidth = font.widthOfTextAtSize(text, size)
        textHeight = font.heightAtSize(size)
      }
      if (size < requestedSize) fitted += 1
      const x =
        width / 2 - (textWidth / 2) * Math.cos(radians) + (textHeight / 2) * Math.sin(radians)
      const y =
        height / 2 - (textWidth / 2) * Math.sin(radians) - (textHeight / 2) * Math.cos(radians)
      page.drawText(text, { x, y, size, font, color: ink, opacity, rotate: degrees(angle) })
    }
    const name = outputNameFor(input, withSuffix(file.name, "-watermark", "pdf"), "pdf")
    const bytes = await savePdf(document)
    return {
      files: [pdfFile(name, bytes)],
      text: [
        `Stamped “${text}” across ${pages.length} page${pages.length === 1 ? "" : "s"} at ${Math.round(angle)}° and ${Math.round(opacity * 100)}% opacity.`,
        ...(fitted > 0
          ? [`The text was scaled down on ${fitted} page${fitted === 1 ? "" : "s"} to keep it inside the page.`]
          : []),
        `Saved ${name} (${formatBytes(bytes.length)}).`,
      ].join("\n"),
    }
  },
  "Stamped",
)

const pdfPageNumbers = defineTool(
  "pdf-page-numbers",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to number."))
    const format = optionString(input, "format", "Page {page} of {pages}").trim()
    if (!format.includes("{page}") && !format.includes("{pages}")) {
      fail("Use {page} or {pages} in the format.")
    }
    const document = await loadPdf(file)
    const { StandardFonts, rgb } = await import("pdf-lib")
    const font = await document.embedFont(StandardFonts.Helvetica)
    const color = hexColor(optionString(input, "color", "#211D17"), "#211D17")
    const ink = rgb(color.r / 255, color.g / 255, color.b / 255)
    const pageCount = document.getPageCount()
    const startPage = Math.trunc(optionNumber(input, "startPage", 1))
    if (startPage < 1 || startPage > pageCount) {
      fail(`Start page ${startPage} is outside this ${pageCount}-page PDF.`)
    }
    const startNumber = Math.max(0, Math.trunc(optionNumber(input, "startNumber", 1)))
    const position = optionString(input, "position", "bottom-center")
    const margin = clamp(optionNumber(input, "margin", 24), 0, 120)
    const requestedSize = clamp(optionNumber(input, "fontSize", 10), 6, 36)
    let firstLabel = ""
    for (let index = startPage - 1; index < pageCount; index += 1) {
      const page = document.getPage(index)
      const { width, height } = page.getSize()
      const label = format
        .replaceAll("{page}", String(startNumber + index - (startPage - 1)))
        .replaceAll("{pages}", String(pageCount))
      if (firstLabel.length === 0) firstLabel = label
      let size = requestedSize
      let textWidth = font.widthOfTextAtSize(label, size)
      const available = Math.max(1, width - margin * 2)
      if (textWidth > available) {
        size = Math.max(6, size * (available / textWidth))
        textWidth = font.widthOfTextAtSize(label, size)
      }
      const x = position.endsWith("left")
        ? margin
        : position.endsWith("right")
          ? width - margin - textWidth
          : (width - textWidth) / 2
      const y = position.startsWith("top") ? height - margin - size : margin
      page.drawText(label, { x, y, size, font, color: ink })
    }
    const stamped = pageCount - startPage + 1
    const name = outputNameFor(input, "numbered.pdf", "pdf")
    const bytes = await savePdf(document)
    return {
      files: [pdfFile(name, bytes)],
      text: [
        `Numbered ${stamped} of ${pageCount} pages from page ${startPage}${startNumber === 1 ? "" : ` starting at ${startNumber}`}.`,
        `First label: “${firstLabel}” at ${position.replace("-", " ")}.`,
        `Saved ${name} (${formatBytes(bytes.length)}).`,
      ].join("\n"),
    }
  },
  "Numbered",
)

const imagesToPdf = defineTool(
  "images-to-pdf",
  async (input) => {
    const files = requireFiles(input, "Stage at least one image.")
    const { PDFDocument, rgb } = await import("pdf-lib")
    const output = await PDFDocument.create()
    const pageSize = optionString(input, "pageSize", "fit")
    const orientation = optionString(input, "orientation", "auto")
    const fit = optionString(input, "fit", "contain")
    const margin = clamp(optionNumber(input, "margin", 24), 0, 120)
    const background = hexColor(optionString(input, "background", "#FFFFFF"), "#FFFFFF")
    const paper = rgb(background.r / 255, background.g / 255, background.b / 255)
    for (const file of files) {
      requireImageFile(file)
      const source = await embedImage(output, file)
      let width: number
      let height: number
      if (pageSize === "a4" || pageSize === "letter") {
        const base = pageSize === "letter" ? { width: 612, height: 792 } : { width: 595.28, height: 841.89 }
        const landscape =
          orientation === "landscape" || (orientation === "auto" && source.width > source.height)
        width = landscape ? base.height : base.width
        height = landscape ? base.width : base.height
      } else {
        width = source.width + margin * 2
        height = source.height + margin * 2
      }
      const page = output.addPage([width, height])
      page.drawRectangle({ x: 0, y: 0, width, height, color: paper })
      const availableWidth = Math.max(1, width - margin * 2)
      const availableHeight = Math.max(1, height - margin * 2)
      const scale =
        fit === "cover"
          ? Math.max(availableWidth / source.width, availableHeight / source.height)
          : Math.min(availableWidth / source.width, availableHeight / source.height)
      const drawWidth = source.width * scale
      const drawHeight = source.height * scale
      page.drawImage(source.image, {
        x: (width - drawWidth) / 2,
        y: (height - drawHeight) / 2,
        width: drawWidth,
        height: drawHeight,
      })
    }
    const first = files[0]
    const fallback = withSuffix(first?.name ?? "images", files.length > 1 ? "-images" : "", "pdf")
    const name = outputNameFor(input, fallback, "pdf")
    const bytes = await savePdf(output)
    const sizeLabel =
      pageSize === "a4" ? "A4" : pageSize === "letter" ? "Letter" : "fit to each image"
    const orientationLabel =
      pageSize === "fit" ? "" : orientation === "auto" ? "auto orientation" : orientation
    return {
      files: [pdfFile(name, bytes)],
      text: [
        `Combined ${files.length} image${files.length === 1 ? "" : "s"} into ${name}.`,
        `${files.length} page${files.length === 1 ? "" : "s"} · ${sizeLabel}${orientationLabel.length > 0 ? ` ${orientationLabel}` : ""} · ${fit} fit · ${formatBytes(bytes.length)}.`,
        "Images stay in the order they were staged.",
      ].join("\n"),
    }
  },
  "Combined",
)

const pdfToImages = defineTool(
  "pdf-to-images",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a PDF to render."))
    const format = optionString(input, "format", "png").toLowerCase() === "jpeg" ? "jpeg" : "png"
    const dpi = clamp(optionNumber(input, "dpi", 150), 36, 600)
    const quality = clamp(optionNumber(input, "quality", 90), 10, 100) / 100
    const rawPrefix = optionString(input, "prefix", "page").trim()
    const prefix =
      rawPrefix
        .replace(/[^a-z0-9-_]+/gi, "-")
        .replace(/^-+|-+$/g, "") || "page"
    const opened = await openPdf(file)
    try {
      const pages = parsePageList(optionString(input, "pages", "all"), opened.document.numPages, true)
      if (pages.length > 200) {
        fail(`That would render ${pages.length} images. Render fewer pages at once.`)
      }
      const digits = Math.max(2, String(opened.document.numPages).length)
      const base = baseName(file.name) || "document"
      const mime = format === "jpeg" ? JPEG_MIME : PNG_MIME
      const extension = format === "jpeg" ? "jpg" : "png"
      const outputs: File[] = []
      let totalBytes = 0
      for (const page of pages) {
        const rendered = await renderPage(opened.document, page + 1, dpi)
        const blob = await canvasBlob(
          rendered.canvas,
          mime,
          format === "jpeg" ? quality : undefined,
        )
        if (blob.type.length > 0 && blob.type !== mime) {
          fail(`This browser encoded ${mime} as ${blob.type}. Try PNG instead.`)
        }
        const bytes = new Uint8Array(await blob.arrayBuffer())
        totalBytes += bytes.length
        const name = `${base}-${prefix}-${String(page + 1).padStart(digits, "0")}.${extension}`
        outputs.push(makeFile(name, mime, [bytes]))
      }
      return {
        files: outputs,
        text: [
          `Rendered ${pages.length} page${pages.length === 1 ? "" : "s"} from ${file.name} at ${Math.round(dpi)} DPI as ${format.toUpperCase()}.`,
          `${outputs.length} file${outputs.length === 1 ? "" : "s"} · ${formatBytes(totalBytes)} total · ${pageLabel(pages)}.`,
        ].join("\n"),
      }
    } finally {
      await closePdf(opened)
    }
  },
  "Rendered",
)

const pdfFlatten = defineTool(
  "pdf-flatten",
  async (input) => {
    const file = requirePdfFile(requireFile(input, "Stage a filled form to flatten."))
    const document = await loadPdf(file)
    const { PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField } = await import(
      "pdf-lib"
    )
    const form = document.getForm()
    const fields = form.getFields()
    const textFields = fields.filter((field) => field instanceof PDFTextField).length
    const checkboxes = fields.filter((field) => field instanceof PDFCheckBox).length
    const dropdowns = fields.filter((field) => field instanceof PDFDropdown).length
    const radioGroups = fields.filter((field) => field instanceof PDFRadioGroup).length
    const optionLists = fields.filter((field) => field instanceof PDFOptionList).length
    if (fields.length > 0) {
      try {
        form.flatten({ updateFieldAppearances: optionBoolean(input, "updateAppearances", true) })
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : "The form could not be flattened."
        fail(
          `Could not flatten this form: ${message} Try turning off “Update field appearances” and run again.`,
        )
      }
    }
    if (optionBoolean(input, "removeMetadata", false)) clearDocumentInfo(document)
    const name = outputNameFor(input, "flat.pdf", "pdf")
    const bytes = await savePdf(document)
    const typeBits = [
      textFields > 0 ? `${textFields} text` : "",
      checkboxes > 0 ? `${checkboxes} checkbox${checkboxes === 1 ? "" : "es"}` : "",
      dropdowns > 0 ? `${dropdowns} dropdown${dropdowns === 1 ? "" : "s"}` : "",
      radioGroups > 0 ? `${radioGroups} radio group${radioGroups === 1 ? "" : "s"}` : "",
      optionLists > 0 ? `${optionLists} option list${optionLists === 1 ? "" : "s"}` : "",
    ].filter((part) => part.length > 0)
    return {
      files: [pdfFile(name, bytes)],
      text: [
        fields.length === 0
          ? "No interactive form fields were found, so the pages were exported unchanged."
          : `Flattened ${fields.length} field${fields.length === 1 ? "" : "s"}${typeBits.length > 0 ? ` (${typeBits.join(", ")})` : ""}. The form is now read-only.`,
        ...(optionBoolean(input, "removeMetadata", false) ? ["Document info was removed."] : []),
        `Saved ${name} (${formatBytes(bytes.length)}).`,
      ].join("\n"),
    }
  },
  "Flattened",
)

const comparisonLines = (
  firstFile: File,
  secondFile: File | undefined,
  firstPages: ReadonlyArray<ExtractedPage>,
  secondPages: ReadonlyArray<ExtractedPage>,
  statuses: ReadonlyArray<PageStatus>,
): string[] => {
  const changed = statuses.filter((status) => status.state === "changed")
  const added = statuses.filter((status) => status.state === "added")
  const removed = statuses.filter((status) => status.state === "removed")
  const noText = statuses.filter((status) => status.state === "no-text")
  const lines = [
    `${firstFile.name} — ${firstPages.length} page${firstPages.length === 1 ? "" : "s"}, ${formatBytes(firstFile.size)}`,
    secondFile === undefined
      ? "No second file — stage another PDF to compare two documents."
      : `${secondFile.name} — ${secondPages.length} page${secondPages.length === 1 ? "" : "s"}, ${formatBytes(secondFile.size)}`,
    "",
    `Changed: ${changed.length === 0 ? "none" : changed.map((status) => status.page).join(", ")}`,
    `Added: ${added.length === 0 ? "none" : added.map((status) => status.page).join(", ")}`,
    `Removed: ${removed.length === 0 ? "none" : removed.map((status) => status.page).join(", ")}`,
    `No text layer: ${noText.length === 0 ? "none" : noText.map((status) => status.page).join(", ")}`,
  ]
  if (secondFile === undefined) {
    lines.push("", "Only one PDF was staged, so its text was compared with itself.")
  }
  for (const status of statuses) {
    if (status.state === "same") continue
    const label =
      status.state === "changed"
        ? "changed"
        : status.state === "added"
          ? "only in the second PDF"
          : status.state === "removed"
            ? "only in the first PDF"
            : "no text layer"
    lines.push("", `Page ${status.page}: ${label}`)
    for (const line of status.difference.added.slice(0, 4)) lines.push(`  + ${line}`)
    for (const line of status.difference.removed.slice(0, 4)) lines.push(`  - ${line}`)
    if (status.difference.added.length > 4) {
      lines.push(`  + … and ${status.difference.added.length - 4} more added lines`)
    }
    if (status.difference.removed.length > 4) {
      lines.push(`  - … and ${status.difference.removed.length - 4} more removed lines`)
    }
  }
  if (changed.length === 0 && added.length === 0 && removed.length === 0 && noText.length === 0) {
    lines.push("", "No page changes were found in the text layer.")
  }
  return lines
}

const pdfCompare = defineTool(
  "pdf-compare",
  async (input) => {
    const files = requireFiles(input, "Stage the first PDF to compare.")
    const firstFile = requirePdfFile(files[0] ?? fail("Stage the first PDF to compare."))
    const secondFile = files[1] === undefined ? undefined : requirePdfFile(files[1])
    const requestedMode = optionString(input, "mode", "summary")
    const mode =
      requestedMode === "side-by-side" || requestedMode === "difference"
        ? requestedMode
        : "summary"
    const dpi = clamp(optionNumber(input, "dpi", 96), 48, 200)
    const includeUnchanged = optionBoolean(input, "includeUnchanged", false)
    const firstOpened = await openPdf(firstFile)
    let secondOpened: OpenedPdf | undefined
    try {
      if (secondFile !== undefined) secondOpened = await openPdf(secondFile)
      const firstPages = await extractPageText(firstOpened.document)
      const secondPages =
        secondOpened === undefined ? firstPages : await extractPageText(secondOpened.document)
      const statuses = comparePageStatuses(firstPages, secondPages)
      const visualCandidates = statuses.filter(
        (status) => includeUnchanged || status.state !== "same",
      )
      const visualPages = mode === "summary" ? [] : visualCandidates.slice(0, MAX_VISUAL_PAGES)
      const reportLines = comparisonLines(firstFile, secondFile, firstPages, secondPages, statuses)
      if (
        mode !== "summary" &&
        secondOpened !== undefined &&
        visualCandidates.length > visualPages.length
      ) {
        reportLines.push(
          "",
          `Visual pages are limited to the first ${MAX_VISUAL_PAGES}. Use Summary mode for the full text report.`,
        )
      }
      const { PDFDocument } = await import("pdf-lib")
      const output = await PDFDocument.create()
      await addReportPages(output, "Paper Compare", reportLines)
      let visualPageCount = 0
      if (mode !== "summary" && secondOpened !== undefined) {
        const gap = 16
        for (const status of visualPages) {
          const firstRendered =
            status.page <= firstPages.length
              ? await renderPage(firstOpened.document, status.page, dpi)
              : undefined
          const secondRendered =
            secondOpened !== undefined && status.page <= secondPages.length
              ? await renderPage(secondOpened.document, status.page, dpi)
              : undefined
          const comparison = comparisonCanvas(firstRendered, secondRendered, mode, gap)
          const png = await canvasBytes(comparison.canvas, PNG_MIME)
          const image = await output.embedPng(png)
          const width = (comparison.width * 72) / dpi
          const height = (comparison.height * 72) / dpi
          const page = output.addPage([width, height])
          page.drawImage(image, { x: 0, y: 0, width, height })
          visualPageCount += 1
        }
      }
      const name = outputNameFor(input, withSuffix(firstFile.name, "-comparison", "pdf"), "pdf")
      const bytes = await savePdf(output)
      const changed = statuses.filter((status) => status.state === "changed")
      const added = statuses.filter((status) => status.state === "added")
      const removed = statuses.filter((status) => status.state === "removed")
      const noText = statuses.filter((status) => status.state === "no-text")
      const lines = [
        `Compared ${firstFile.name} (${firstPages.length} pages) with ${secondFile?.name ?? "itself"}.`,
        secondFile === undefined
          ? "Only one PDF was staged. Stage a second PDF to see real differences."
          : "",
        `Changed pages: ${changed.length === 0 ? "none" : changed.map((status) => status.page).join(", ")}.`,
        added.length > 0
          ? `Pages only in the second PDF: ${added.map((status) => status.page).join(", ")}.`
          : "",
        removed.length > 0
          ? `Pages only in the first PDF: ${removed.map((status) => status.page).join(", ")}.`
          : "",
        noText.length > 0
          ? `Pages without a text layer: ${noText.map((status) => status.page).join(", ")}. OCR is needed to compare them.`
          : "",
        mode === "summary"
          ? "Saved a summary report. Choose Side by side or Difference to include page images."
          : visualPageCount > 0
            ? `Saved a report plus ${visualPageCount} comparison page${visualPageCount === 1 ? "" : "s"}.`
            : "Saved a summary report. Stage a second PDF to build visual comparison pages.",
        `${name} · ${formatBytes(bytes.length)}`,
      ]
      if (files.length > 2) lines.push("Only the first two staged PDFs were compared.")
      return { files: [pdfFile(name, bytes)], text: lines.filter((line) => line.length > 0).join("\n") }
    } finally {
      await closePdf(secondOpened)
      await closePdf(firstOpened)
    }
  },
  "Compared",
)

export const toolModules: Readonly<Record<string, ToolModule>> = {
  "pdf-merge": pdfMerge,
  "pdf-split": pdfSplit,
  "pdf-compress": pdfCompress,
  "pdf-organizer": pdfOrganizer,
  "pdf-sign": pdfSign,
  "pdf-redact": pdfRedact,
  "pdf-watermark": pdfWatermark,
  "pdf-page-numbers": pdfPageNumbers,
  "images-to-pdf": imagesToPdf,
  "pdf-to-images": pdfToImages,
  "pdf-flatten": pdfFlatten,
  "pdf-compare": pdfCompare,
}
