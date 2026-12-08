import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  baseName,
  catchPdfInput,
  inspectPdfPages,
  loadPdf,
  pageLabel,
  pageSlug,
  parseRangeGroups,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
  uniqueName,
} from "../_shared/pdf.ts"

type SplitValues = ValuesOf<typeof meta.fields>

const split = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: SplitValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0] ?? pdfInputError("Stage a PDF to split.")
  const source = await loadPdf(requirePdfFile(file))
  const { PDFDocument } = await import("pdf-lib")
  const pageCount = source.getPageCount()
  const allPages = source.getPageIndices()
  const mode = input.values.mode
  const uniquePages = (groups: ReadonlyArray<ReadonlyArray<number>>): number[] => {
    const pages: number[] = []
    for (const group of groups) {
      for (const page of group) {
        if (!pages.includes(page)) pages.push(page)
      }
    }
    return pages
  }
  let groups: number[][]
  let removedPages: number[] = []
  if (mode === "each") {
    groups = allPages.map((index) => [index])
  } else if (mode === "chunks") {
    const size = Math.max(1, Math.floor(input.values.chunkSize))
    groups = []
    for (let start = 0; start < pageCount; start += size) {
      groups.push(
        Array.from({ length: Math.min(size, pageCount - start) }, (_, offset) => start + offset),
      )
    }
  } else if (mode === "extract") {
    const pages = uniquePages(parseRangeGroups(input.values.ranges, pageCount))
    if (pages.length === 0) pdfInputError("No pages matched those ranges.")
    groups = [pages]
  } else if (mode === "remove") {
    removedPages = uniquePages(parseRangeGroups(input.values.ranges, pageCount)).sort(
      (left, right) => left - right,
    )
    const remaining = allPages.filter((page) => !removedPages.includes(page))
    if (remaining.length === 0) {
      pdfInputError("That would remove every page. Leave at least one page in the PDF.")
    }
    groups = [remaining]
  } else if (mode === "odd-even") {
    const pages = allPages.filter((index) =>
      input.values.parity === "odd" ? index % 2 === 0 : index % 2 === 1,
    )
    if (pages.length === 0) {
      pdfInputError(`This PDF has no ${input.values.parity} pages.`)
    }
    groups = [pages]
  } else {
    groups = parseRangeGroups(input.values.ranges, pageCount)
  }
  if (groups.length === 0) pdfInputError("Add at least one page range.")
  if (groups.length > 200) {
    pdfInputError(`That would create ${groups.length} PDFs. Split fewer ranges at once.`)
  }
  const base = baseName(file.name) || "document"
  const used = new Set<string>()
  const outputs: File[] = []
  const summaries: string[] = []
  for (const [index, pages] of groups.entries()) {
    if (pages.length === 0) continue
    abortIfNeeded(signal)
    progress(5 + Math.round((index / groups.length) * 85), `Writing part ${index + 1}`)
    const document = await PDFDocument.create()
    const copied = await document.copyPages(source, pages)
    for (const page of copied) document.addPage(page)
    const candidate =
      mode === "odd-even"
        ? `${base}-${input.values.parity}-pages.pdf`
        : `${base}-${pageSlug(pages)}.pdf`
    const name = uniqueName(candidate, used, "pdf")
    const bytes = await savePdf(document)
    outputs.push(pdfFile(name, bytes))
    summaries.push(
      `${name} — ${pageLabel(pages)} (${pages.length} page${pages.length === 1 ? "" : "s"})`,
    )
  }
  if (outputs.length === 0) pdfInputError("No pages matched those ranges.")
  progress(100, "Done")
  const count = `${outputs.length} PDF${outputs.length === 1 ? "" : "s"}`
  const intro =
    mode === "extract"
      ? `Extracted ${pageLabel(groups[0] ?? [])} from ${file.name} (${pageCount} pages) into ${count}:`
      : mode === "remove"
        ? `Removed ${pageLabel(removedPages)} from ${file.name} (${pageCount} pages); wrote ${count} with the remaining pages:`
        : mode === "odd-even"
          ? `Extracted ${input.values.parity} pages from ${file.name} (${pageCount} pages) into ${count}:`
          : `Split ${file.name} (${pageCount} pages) into ${count}:`
  const lines = [intro, ...summaries.slice(0, 24).map((line) => `- ${line}`)]
  if (summaries.length > 24) lines.push(`… and ${summaries.length - 24} more.`)
  return {
    blocks: outputs.map((output) => B.file(output.name, "application/pdf", output)),
    primaryText: lines.join("\n"),
  }
}

/**
 * Pure pdf-lib page copying, so the pooled worker job path can run it. The
 * range grammar, output slugs and duplicate-name suffixing match the frozen
 * implementation.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not split this PDF", async () =>
      split(input, ctx.progress, ctx.signal),
    ),
})
