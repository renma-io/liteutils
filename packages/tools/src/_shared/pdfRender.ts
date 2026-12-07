/**
 * PDF text and page rasterisation shared by the Batch 5 document jobs.
 *
 * The code is copied from the frozen `pdf.ts` implementation. pdf.js is
 * imported lazily; nothing here runs during prerender or in a worker unless a
 * main-thread job calls it. `pdf-lib` report pages are also built here so the
 * comparison job and the word counter agree on one text layout.
 */

import type { PDFDocument as PdfLibDocument, PDFFont } from "pdf-lib"
import type {
  PDFDocumentLoadingTask,
  PDFDocumentProxy,
  PDFPageProxy,
  PageViewport,
} from "pdfjs-dist"
import { fmt } from "@liteutils/toolkit"

export interface OpenedPdf {
  readonly document: PDFDocumentProxy
  readonly loadingTask: PDFDocumentLoadingTask
}

export interface RenderedPdfPage {
  readonly canvas: HTMLCanvasElement
  readonly width: number
  readonly height: number
  readonly viewport: PageViewport
}

export interface PdfTextItem {
  readonly str: string
  readonly hasEOL: boolean
  readonly transform: ReadonlyArray<number>
  readonly width: number
  readonly height: number
}

export interface ExtractedPdfPage {
  readonly text: string
  readonly itemCount: number
}

export interface PdfTextDifference {
  readonly added: ReadonlyArray<string>
  readonly removed: ReadonlyArray<string>
}

export type PdfPageState = "same" | "changed" | "added" | "removed" | "no-text"

export interface PdfPageStatus {
  readonly page: number
  readonly state: PdfPageState
  readonly difference: PdfTextDifference
}

const MAX_RENDER_SIDE = 12_000
const MAX_RENDER_PIXELS = 40_000_000

const fail = (message: string): never => {
  throw new Error(message)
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

export const createCanvas = (width: number, height: number): HTMLCanvasElement => {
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
  if (context === null) throw new Error("Canvas 2D is unavailable in this browser.")
  return context
}

let pdfjsModule: Promise<typeof import("pdfjs-dist")> | undefined

export const loadPdfJs = (): Promise<typeof import("pdfjs-dist")> => {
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

export const openPdf = async (file: File): Promise<OpenedPdf> => {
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
    return fail(
      `Could not read ${file.name} for rendering. Try another PDF or repair this one first.`,
    )
  }
}

export const closePdf = async (opened: OpenedPdf | undefined): Promise<void> => {
  if (opened === undefined) return
  await opened.loadingTask.destroy().catch(() => undefined)
}

export const canvasBlob = (
  canvas: HTMLCanvasElement,
  mime: string,
  quality?: number,
): Promise<Blob> =>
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

export const canvasBytes = async (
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

export const renderPdfPage = async (
  document: PDFDocumentProxy,
  pageNumber: number,
  dpi: number,
): Promise<RenderedPdfPage> => {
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

export const pageTextItems = async (page: PDFPageProxy): Promise<PdfTextItem[]> => {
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

export interface PdfBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const numberAt = (values: ReadonlyArray<number>, index: number, fallback: number): number =>
  values[index] ?? fallback

/** The page-space box behind one pdf.js text item, copied from the frozen PDF job. */
export const pdfTextBoxOf = (item: PdfTextItem): PdfBox => {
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

const isWordCharacter = (character: string | undefined): boolean =>
  character !== undefined && /[\p{L}\p{N}_]/u.test(character)

/** Find every search hit across the joined text items and return its boxes. */
export const findPdfTextBoxes = (
  items: ReadonlyArray<PdfTextItem>,
  search: string,
  matchCase: boolean,
  wholeWord: boolean,
): { readonly boxes: ReadonlyArray<PdfBox>; readonly matchCount: number } => {
  if (items.length === 0) return { boxes: [], matchCount: 0 }
  const parts: Array<{ readonly index: number; readonly text: string }> = []
  items.forEach((item, index) => {
    const text = item.str.replace(/\s+/gu, " ").trim()
    if (text.length > 0) parts.push({ index, text })
  })
  if (parts.length === 0) return { boxes: [], matchCount: 0 }
  const joined = parts.map((part) => part.text).join(" ")
  const haystack = matchCase ? joined : joined.toLowerCase()
  const needle = (matchCase ? search : search.toLowerCase()).replace(/\s+/gu, " ").trim()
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
    if (item !== undefined) boxes.push(pdfTextBoxOf(item))
  }
  return { boxes, matchCount }
}

/** Map a page-space box to the rendered canvas, with the frozen padding. */
export const pdfCanvasBoxOf = (box: PdfBox, viewport: PageViewport, padding: number): PdfBox => {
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

export const extractPageText = async (
  document: PDFDocumentProxy,
): Promise<ReadonlyArray<ExtractedPdfPage>> => {
  const pages: Array<ExtractedPdfPage> = []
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

export const normalizedPdfLines = (text: string): string[] =>
  text
    .split(/\r?\n/u)
    .map((line) => line.replace(/\s+/gu, " ").trim())
    .filter((line) => line.length > 0)

export const diffPdfLines = (before: string, after: string): PdfTextDifference => {
  const beforeSet = new Set(normalizedPdfLines(before))
  const afterSet = new Set(normalizedPdfLines(after))
  return {
    added: [...afterSet].filter((line) => !beforeSet.has(line)),
    removed: [...beforeSet].filter((line) => !afterSet.has(line)),
  }
}

export const comparePdfPages = (
  first: ReadonlyArray<ExtractedPdfPage>,
  second: ReadonlyArray<ExtractedPdfPage>,
): ReadonlyArray<PdfPageStatus> => {
  const pageCount = Math.max(first.length, second.length)
  const statuses: Array<PdfPageStatus> = []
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
    const firstLines = normalizedPdfLines(firstPage.text)
    const secondLines = normalizedPdfLines(secondPage.text)
    const same =
      firstLines.length === secondLines.length &&
      firstLines.every((line, lineIndex) => line === secondLines[lineIndex])
    statuses.push({
      page: index + 1,
      state: same ? "same" : "changed",
      difference: same ? { added: [], removed: [] } : diffPdfLines(firstPage.text, secondPage.text),
    })
  }
  return statuses
}

/** The text half of the comparison report, shared with the report PDF pages. */
export const comparisonReportLines = (
  firstFile: File,
  secondFile: File | undefined,
  firstPages: ReadonlyArray<ExtractedPdfPage>,
  secondPages: ReadonlyArray<ExtractedPdfPage>,
  statuses: ReadonlyArray<PdfPageStatus>,
): string[] => {
  const changed = statuses.filter((status) => status.state === "changed")
  const added = statuses.filter((status) => status.state === "added")
  const removed = statuses.filter((status) => status.state === "removed")
  const noText = statuses.filter((status) => status.state === "no-text")
  const lines = [
    `${firstFile.name} — ${firstPages.length} page${firstPages.length === 1 ? "" : "s"}, ${fmt.bytes(firstFile.size)}`,
    secondFile === undefined
      ? "No second file — stage another PDF to compare two documents."
      : `${secondFile.name} — ${secondPages.length} page${secondPages.length === 1 ? "" : "s"}, ${fmt.bytes(secondFile.size)}`,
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

const wrapText = (font: PDFFont, text: string, size: number, maxWidth: number): string[] => {
  const words = text.split(/\s+/u).filter((word) => word.length > 0)
  if (words.length === 0) return [""]
  const lines: Array<string> = []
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

export const addPdfReportPages = async (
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

export const comparisonCanvas = (
  first: RenderedPdfPage | undefined,
  second: RenderedPdfPage | undefined,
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
