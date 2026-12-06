import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  formatBytes,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"

type MergeValues = ValuesOf<typeof meta.fields>

const merge = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: MergeValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  if (input.files.length === 0) pdfInputError("Stage at least one PDF to merge.")
  const { PDFDocument } = await import("pdf-lib")
  const output = await PDFDocument.create()
  const details: string[] = []
  let totalPages = 0
  for (const [index, file] of input.files.entries()) {
    abortIfNeeded(signal)
    progress(5 + Math.round((index / input.files.length) * 80), `Merging ${file.name}`)
    const source = await loadPdf(requirePdfFile(file))
    const copied = await output.copyPages(source, source.getPageIndices())
    for (const page of copied) output.addPage(page)
    totalPages += copied.length
    details.push(`${file.name} (${copied.length} page${copied.length === 1 ? "" : "s"})`)
  }
  const name = outputNameFor(input.values.outputName, "merged.pdf", "pdf")
  progress(92, "Writing PDF")
  abortIfNeeded(signal)
  const bytes = await savePdf(output)
  progress(100, "Done")
  const text = [
    input.files.length === 1
      ? `Only one PDF was staged, so its pages were copied into ${name}.`
      : `Merged ${input.files.length} PDFs into ${name}.`,
    details.join(" + "),
    `${totalPages} pages · ${formatBytes(bytes.length)}`,
  ].join("\n")
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: text,
  }
}

/**
 * Pure pdf-lib merging, so the pooled worker job path can run it. The frozen
 * output naming, page order and result wording are copied verbatim.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not merge these PDFs", async () =>
      merge(input, ctx.progress, ctx.signal),
    ),
})
