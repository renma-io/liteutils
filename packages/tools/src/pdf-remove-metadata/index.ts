import { B, defineJob, type Result } from "@liteutils/toolkit"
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
} from "../_shared/pdf.ts"
import { meta } from "./meta.ts"

const clean = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: { readonly removeXmp: boolean; readonly outputName: string }
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const source = input.files[0] ?? pdfInputError("Stage a PDF to clean.")
  const file = requirePdfFile(source)
  abortIfNeeded(signal)
  progress(10, `Reading ${file.name}`)
  const document = await loadPdf(file)
  const pages = document.getPageCount()
  clearDocumentInfo(document)
  let xmpRemoved = false
  if (input.values.removeXmp) {
    const { PDFName } = await import("pdf-lib")
    xmpRemoved = document.catalog.delete(PDFName.of("Metadata"))
  }
  abortIfNeeded(signal)
  progress(80, "Writing the clean copy")
  const name = outputNameFor(input.values.outputName, "no-metadata.pdf", "pdf")
  const bytes = await savePdf(document)
  const output = pdfFile(name, bytes)
  progress(100, "Done")
  return {
    blocks: [
      B.file(name, "application/pdf", output),
      B.stats([
        ["Pages", String(pages)],
        ["Document info", "cleared"],
        ["XMP packet", xmpRemoved ? "removed" : input.values.removeXmp ? "not present" : "kept"],
        ["Output", `${name} · ${formatBytes(output.size)}`],
      ]),
    ],
    primaryText: `Removed document metadata from ${file.name} and saved ${name}.`,
  }
}

/**
 * pdf-lib runs in the pooled worker with no DOM dependency. The cleaner is a
 * small file-producing job so its `produces` contract stays honest.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not clean this PDF", async () =>
      clean(input, ctx.progress, ctx.signal),
    ),
})
