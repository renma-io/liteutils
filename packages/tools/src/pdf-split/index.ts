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
  const mode = input.values.mode
  let groups: number[][]
  if (mode === "each") {
    groups = source.getPageIndices().map((index) => [index])
  } else if (mode === "chunks") {
    const size = Math.max(1, Math.floor(input.values.chunkSize))
    groups = []
    for (let start = 0; start < pageCount; start += size) {
      groups.push(
        Array.from({ length: Math.min(size, pageCount - start) }, (_, offset) => start + offset),
      )
    }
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
    const name = uniqueName(`${base}-${pageSlug(pages)}.pdf`, used, "pdf")
    const bytes = await savePdf(document)
    outputs.push(pdfFile(name, bytes))
    summaries.push(
      `${name} — ${pageLabel(pages)} (${pages.length} page${pages.length === 1 ? "" : "s"})`,
    )
  }
  if (outputs.length === 0) pdfInputError("No pages matched those ranges.")
  progress(100, "Done")
  const lines = [
    `Split ${file.name} (${pageCount} pages) into ${outputs.length} PDF${outputs.length === 1 ? "" : "s"}:`,
    ...summaries.slice(0, 24).map((line) => `- ${line}`),
  ]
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
