import { B, fmt, type Result } from "@liteutils/toolkit"
import {
  PdfInputError,
  abortIfNeeded,
  baseName,
  formatBytes,
  loadPdf,
  outputNameFor,
  pdfFile,
  requirePdfFile,
  savePdf,
} from "./pdf.ts"

export interface StudioSource {
  readonly id: string
  readonly file: File
}

export interface StudioPageEntry {
  readonly id: string
  readonly fileId: string
  readonly sourcePage: number
  readonly rotation: number
}

const rotationOf = (angle: number): number => ((angle % 360) + 360) % 360

/**
 * Pure pdf-lib export for PDF Studio: every page card points at one source
 * file and one page index, so a single output can combine pages from several
 * PDFs in any visible order. The source documents are never modified.
 */
export const exportStudioPdf = async (
  sources: ReadonlyArray<StudioSource>,
  pages: ReadonlyArray<StudioPageEntry>,
  outputName: string,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (sources.length === 0) throw new PdfInputError("Add at least one PDF to the studio.")
  if (pages.length === 0) throw new PdfInputError("Keep at least one page before exporting.")
  const documents = new Map<string, Awaited<ReturnType<typeof loadPdf>>>()
  let sourcePages = 0
  for (const source of sources) {
    abortIfNeeded(signal)
    const document = await loadPdf(requirePdfFile(source.file))
    documents.set(source.id, document)
    sourcePages += document.getPageCount()
  }
  const { PDFDocument, degrees } = await import("pdf-lib")
  const output = await PDFDocument.create()
  progress(25, "Copying pages")
  for (const [index, entry] of pages.entries()) {
    abortIfNeeded(signal)
    const source = documents.get(entry.fileId)
    if (source === undefined) throw new PdfInputError("A source PDF is no longer available.")
    const count = source.getPageCount()
    if (!Number.isInteger(entry.sourcePage) || entry.sourcePage < 0 || entry.sourcePage >= count) {
      throw new PdfInputError(`Page ${entry.sourcePage + 1} is outside a ${count}-page source PDF.`)
    }
    const [copied] = await output.copyPages(source, [entry.sourcePage])
    if (copied === undefined)
      throw new PdfInputError(`Page ${entry.sourcePage + 1} could not be copied.`)
    output.addPage(copied)
    if (entry.rotation !== 0) {
      copied.setRotation(degrees(rotationOf(copied.getRotation().angle + entry.rotation)))
    }
    if (index % 10 === 0) {
      progress(25 + Math.round((index / pages.length) * 50), `Copying page ${index + 1}`)
    }
  }
  progress(80, "Writing PDF")
  const first = sources[0]?.file
  const fallback = `${first === undefined ? "studio" : baseName(first.name) || "studio"}-studio`
  const name = outputNameFor(outputName, fallback)
  const bytes = await savePdf(output)
  progress(100, "Done")
  return {
    primaryText: [
      `Combined ${pages.length} page${pages.length === 1 ? "" : "s"} from ${sources.length} PDF${sources.length === 1 ? "" : "s"} into ${name}.`,
      `${sourcePages} source page${sourcePages === 1 ? "" : "s"} were available; the visible page cards decide the output.`,
      `Saved ${name} (${formatBytes(bytes.length)}). The originals are unchanged.`,
    ].join("\n"),
    blocks: [
      B.file(name, "application/pdf", pdfFile(name, bytes)),
      B.stats([
        ["PDFs", String(sources.length)],
        ["Source pages", String(sourcePages)],
        ["Output pages", String(output.getPageCount())],
        ["Output", `${name} · ${fmt.bytes(bytes.length)}`],
      ]),
    ],
  }
}
