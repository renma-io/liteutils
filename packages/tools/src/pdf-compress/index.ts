import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  clearDocumentInfo,
  formatBytes,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
  withSuffix,
} from "../_shared/pdf.ts"

type CompressValues = ValuesOf<typeof meta.fields>

const compress = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: CompressValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0] ?? pdfInputError("Stage a PDF to compress.")
  progress(10, `Reading ${file.name}`)
  const document = await loadPdf(requirePdfFile(file))
  abortIfNeeded(signal)
  if (input.values.level === "smallest") clearDocumentInfo(document)
  progress(55, "Tightening the file")
  const compressed = await savePdf(document)
  progress(100, "Done")
  const name = outputNameFor(
    input.values.outputName,
    withSuffix(file.name, "-compressed", "pdf"),
    "pdf",
  )
  const change = file.size > 0 ? (1 - compressed.length / file.size) * 100 : 0
  const changeText =
    Math.abs(change) < 0.5
      ? "about the same size"
      : change > 0
        ? `${Math.round(change)}% smaller`
        : `${Math.round(Math.abs(change))}% larger`
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, compressed))],
    primaryText: [
      `Compressed ${file.name}: ${formatBytes(file.size)} → ${formatBytes(compressed.length)} (${changeText}).`,
      input.values.level === "smallest" ? "Document info was removed." : "Document info was kept.",
      "Text stays selectable. Images are not recompressed; this pass tightens the file structure.",
      ...(change < 0
        ? [
            "This PDF was already lean, so the export is larger. Keep the original if size is what matters.",
          ]
        : []),
    ].join("\n"),
  }
}

/**
 * The frozen compression pass is pdf-lib load/save plus optional metadata
 * clearing, so the pooled worker can run it.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not compress this PDF", async () =>
      compress(input, ctx.progress, ctx.signal),
    ),
})
