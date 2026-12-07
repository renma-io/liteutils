import { defineJob } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  catchPdfInput,
  inspectPdfPages,
  loadPdf,
  pdfInputError,
  requirePdfFile,
} from "../_shared/pdf.ts"
import { meta } from "./meta.ts"
import { inspectPdfDocument, renderPdfReport } from "./report.ts"

/**
 * Read-only pdf-lib inspection in the pooled worker. All six presets share the
 * same scan; the locked view only changes how the structured report is
 * rendered, so the output stays a plain-text primary value for chaining.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not inspect this PDF", async () => {
      const source = input.files[0] ?? pdfInputError("Stage a PDF to inspect.")
      const file = requirePdfFile(source)
      abortIfNeeded(ctx.signal)
      ctx.progress(15, "Reading PDF")
      const bytes = new Uint8Array(await file.arrayBuffer())
      const document = await loadPdf(file)
      abortIfNeeded(ctx.signal)
      ctx.progress(45, "Scanning structure")
      const report = inspectPdfDocument(file, document, bytes)
      abortIfNeeded(ctx.signal)
      ctx.progress(90, "Writing report")
      const result = renderPdfReport(report, input.values.view)
      ctx.progress(100, "Done")
      return result
    }),
})
