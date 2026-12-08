import { B, defineJob, type Result } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  catchPdfInput,
  formatBytes,
  inspectPdfPages,
  loadPdf,
  pdfInputError,
  requirePdfFile,
} from "../_shared/pdf.ts"
import { meta } from "./meta.ts"
import { inspectMetadata, inspectSizes, metadataJson, sizeJson, sizeSummary } from "./inspect.ts"

const inspect = async (
  input: { readonly files: ReadonlyArray<File>; readonly values: { readonly view: string } },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const source = input.files[0] ?? pdfInputError("Stage a PDF to inspect.")
  const file = requirePdfFile(source)
  abortIfNeeded(signal)
  progress(12, `Reading ${file.name}`)
  const document = await loadPdf(file)
  abortIfNeeded(signal)
  if (input.values.view === "size") {
    progress(55, "Measuring streams")
    const report = inspectSizes(file, document)
    const json = sizeJson(report)
    progress(100, "Done")
    return {
      blocks: [
        B.metric("File size", formatBytes(report.file.bytes), {
          caption: sizeSummary(report),
        }),
        B.stats([
          ["Pages", String(report.pages)],
          ["Objects", String(report.file.objects)],
          ["Streams", String(report.file.streams)],
          ["File overhead", formatBytes(report.overhead)],
        ]),
        B.table(
          ["Part", "Bytes", "Share"],
          report.breakdown.map((part) => [part.label, formatBytes(part.bytes), `${part.percent}%`]),
          { csvName: "pdf-size.csv" },
        ),
        B.code("json", json, { fileName: "pdf-size.json" }),
      ],
      primaryText: json,
    }
  }
  progress(55, "Reading document information")
  const report = inspectMetadata(file, document, new Uint8Array(await file.arrayBuffer()))
  const json = metadataJson(report)
  progress(100, "Done")
  return {
    blocks: [
      B.code("json", json, { fileName: "pdf-metadata.json" }),
      B.stats([
        ["Pages", String(report.pages.count)],
        ["Page sizes", String(report.pages.sizes.length)],
        ["Metadata fields", String(Object.keys(report.metadata).length)],
        ["Attachments", String(report.features.attachments)],
      ]),
      ...(report.warnings.length === 0
        ? []
        : [B.notice("info", "The document information is sparse", report.warnings.join(" "))]),
    ],
    primaryText: json,
  }
}

/**
 * Read-only pdf-lib inspection in the pooled worker. Both views return JSON
 * text; the size view leads with a file-size metric and its stream table.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not inspect this PDF", async () =>
      inspect(input, ctx.progress, ctx.signal),
    ),
})
