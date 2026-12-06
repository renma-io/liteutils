import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  clearDocumentInfo,
  formatBytes,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"

type FlattenValues = ValuesOf<typeof meta.fields>

const formFacts = async (file: File) => {
  try {
    const document = await loadPdf(requirePdfFile(file))
    return [
      { label: "Pages", value: String(document.getPageCount()) },
      { label: "Form fields", value: String(document.getForm().getFields().length) },
    ]
  } catch {
    return [{ label: "Pages", value: "unreadable" }]
  }
}

const flatten = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: FlattenValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0] ?? pdfInputError("Stage a filled form to flatten.")
  progress(10, `Reading ${file.name}`)
  const document = await loadPdf(requirePdfFile(file))
  const { PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField } = await import(
    "pdf-lib"
  )
  const form = document.getForm()
  const fields = form.getFields()
  const textFields = fields.filter((field) => field instanceof PDFTextField).length
  const checkboxes = fields.filter((field) => field instanceof PDFCheckBox).length
  const dropdowns = fields.filter((field) => field instanceof PDFDropdown).length
  const radioGroups = fields.filter((field) => field instanceof PDFRadioGroup).length
  const optionLists = fields.filter((field) => field instanceof PDFOptionList).length
  abortIfNeeded(signal)
  progress(45, "Flattening fields")
  if (fields.length > 0) {
    try {
      form.flatten({ updateFieldAppearances: input.values.updateAppearances })
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "The form could not be flattened."
      pdfInputError(
        `Could not flatten this form: ${message} Try turning off “Update field appearances” and run again.`,
      )
    }
  }
  if (input.values.removeMetadata) clearDocumentInfo(document)
  progress(80, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(input.values.outputName, "flat.pdf", "pdf")
  const bytes = await savePdf(document)
  progress(100, "Done")
  const typeBits = [
    textFields > 0 ? `${textFields} text` : "",
    checkboxes > 0 ? `${checkboxes} checkbox${checkboxes === 1 ? "" : "es"}` : "",
    dropdowns > 0 ? `${dropdowns} dropdown${dropdowns === 1 ? "" : "s"}` : "",
    radioGroups > 0 ? `${radioGroups} radio group${radioGroups === 1 ? "" : "s"}` : "",
    optionLists > 0 ? `${optionLists} option list${optionLists === 1 ? "" : "s"}` : "",
  ].filter((part) => part.length > 0)
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      fields.length === 0
        ? "No interactive form fields were found, so the pages were exported unchanged."
        : `Flattened ${fields.length} field${fields.length === 1 ? "" : "s"}${typeBits.length > 0 ? ` (${typeBits.join(", ")})` : ""}. The form is now read-only.`,
      ...(input.values.removeMetadata ? ["Document info was removed."] : []),
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
  }
}

/**
 * pdf-lib form flattening runs without DOM access, so it belongs in the
 * worker pool. The field-type summary and the no-fields copy are unchanged.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: formFacts,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not flatten this PDF", async () =>
      flatten(input, ctx.progress, ctx.signal),
    ),
})
