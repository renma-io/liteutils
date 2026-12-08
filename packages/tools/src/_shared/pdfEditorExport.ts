import { B, fmt, type Result } from "@liteutils/toolkit"
import {
  PdfInputError,
  abortIfNeeded,
  baseName,
  formatBytes,
  hexColor,
  loadPdf,
  outputNameFor,
  pdfFile,
  requirePdfFile,
  savePdf,
} from "./pdf.ts"
import { drawPdfNote } from "./pdfAnnotation.ts"

export interface EditorPageEntry {
  readonly id: string
  readonly sourcePage: number
  readonly rotation: number
}

export interface EditorNote {
  readonly id: string
  readonly pageId: string
  readonly x: number
  readonly y: number
  readonly text: string
  readonly fontSize: number
  readonly color: string
  readonly background: boolean
}

const rotationOf = (angle: number): number => ((angle % 360) + 360) % 360

const validPage = (page: EditorPageEntry, pageCount: number): void => {
  if (!Number.isInteger(page.sourcePage) || page.sourcePage < 0 || page.sourcePage >= pageCount) {
    throw new PdfInputError(`Page ${page.sourcePage + 1} is outside this ${pageCount}-page PDF.`)
  }
}

/**
 * Pure pdf-lib export for the editor and studio workspaces. Pages are copied
 * in the visible order (so a page can appear more than once), each card's
 * extra rotation is added to the source page's existing turn, and notes are
 * burned into the page content at the clicked position.
 */
export const exportEditedPdf = async (
  file: File,
  pages: ReadonlyArray<EditorPageEntry>,
  notes: ReadonlyArray<EditorNote>,
  outputName: string,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  if (pages.length === 0) throw new PdfInputError("Keep at least one page before exporting.")
  for (const page of pages) validPage(page, pageCount)
  abortIfNeeded(signal)
  const { PDFDocument, StandardFonts, degrees, rgb } = await import("pdf-lib")
  const output = await PDFDocument.create()
  progress(20, "Copying pages")
  const copied = await output.copyPages(
    source,
    pages.map((page) => page.sourcePage),
  )
  for (const [index, page] of copied.entries()) {
    output.addPage(page)
    const entry = pages[index]
    if (entry !== undefined && entry.rotation !== 0) {
      page.setRotation(degrees(rotationOf(page.getRotation().angle + entry.rotation)))
    }
  }
  const font = await output.embedFont(StandardFonts.Helvetica)
  const byPage = new Map<string, EditorNote[]>()
  for (const note of notes) {
    if (note.text.trim().length === 0) continue
    const list = byPage.get(note.pageId)
    if (list === undefined) byPage.set(note.pageId, [note])
    else list.push(note)
  }
  let drawn = 0
  try {
    for (const [index, entry] of pages.entries()) {
      abortIfNeeded(signal)
      const page = output.getPage(index)
      const pageNotes = byPage.get(entry.id) ?? []
      for (const note of pageNotes) {
        const color = hexColor(note.color, "#B42318")
        drawPdfNote(page, font, {
          text: note.text,
          x: Math.max(0, Math.min(1, note.x)) * page.getWidth(),
          y: (1 - Math.max(0, Math.min(1, note.y))) * page.getHeight(),
          maxWidth: page.getWidth() * 0.9,
          fontSize: note.fontSize,
          color: rgb(color.r / 255, color.g / 255, color.b / 255),
          background: note.background,
        })
        drawn += 1
      }
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ""
    if (/winansi|encode|cannot encode|unsupported/iu.test(message)) {
      throw new PdfInputError(
        "A note contains characters the built-in PDF font cannot draw. Use plain Latin text or remove the symbols.",
      )
    }
    throw cause
  }
  if (signal.aborted) throw new DOMException("The job was cancelled.", "AbortError")
  progress(80, "Writing PDF")
  const fallback = `${baseName(file.name) || "document"}-edited`
  const name = outputNameFor(outputName, fallback)
  const bytes = await savePdf(output)
  progress(100, "Done")
  return {
    primaryText: [
      `Exported ${pages.length} page${pages.length === 1 ? "" : "s"} from ${file.name} with ${drawn} note${drawn === 1 ? "" : "s"}.`,
      `Saved ${name} (${formatBytes(bytes.length)}).`,
      "The original PDF is unchanged; every page and note lives in the new file.",
    ].join("\n"),
    blocks: [
      B.file(name, "application/pdf", pdfFile(name, bytes)),
      B.stats([
        ["Pages", String(pages.length)],
        ["Notes", String(drawn)],
        ["Source pages", String(pageCount)],
        ["Output", `${name} · ${fmt.bytes(bytes.length)}`],
      ]),
    ],
  }
}
