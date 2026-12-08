import { B, defineJob, type Result } from "@liteutils/toolkit"
import {
  PdfInputError,
  baseName,
  catchPdfInput,
  formatBytes,
  hexColor,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pageLabel,
  parsePageList,
  pdfFile,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"
import { drawPdfNoteAtPosition, type NotePosition } from "../_shared/pdfAnnotation.ts"
import { meta } from "./meta.ts"

const annotate = async (
  file: File,
  values: {
    readonly text: string
    readonly position: NotePosition
    readonly pages: string
    readonly fontSize: number
    readonly color: string
    readonly background: boolean
    readonly outputName: string
  },
): Promise<Result> => {
  if (values.text.trim().length === 0) {
    throw new PdfInputError("Type a note before adding it to the PDF.")
  }
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  const selected = parsePageList(values.pages, pageCount, true)
  if (selected.length === 0) throw new PdfInputError("Choose at least one page for the note.")
  const color = hexColor(values.color, "#B42318")
  const { PDFDocument, StandardFonts, rgb } = await import("pdf-lib")
  const output = await PDFDocument.create()
  const copied = await output.copyPages(
    source,
    Array.from({ length: pageCount }, (_, index) => index),
  )
  for (const page of copied) output.addPage(page)
  const font = await output.embedFont(StandardFonts.Helvetica)
  try {
    for (const index of selected) {
      const page = output.getPage(index)
      drawPdfNoteAtPosition(page, font, {
        text: values.text,
        position: values.position,
        fontSize: values.fontSize,
        color: rgb(color.r / 255, color.g / 255, color.b / 255),
        background: values.background,
        margin: 36,
      })
    }
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : ""
    if (/winansi|encode|cannot encode|unsupported/iu.test(message)) {
      throw new PdfInputError(
        "The note contains characters the built-in PDF font cannot draw. Use plain Latin text or remove the symbols and try again.",
      )
    }
    throw cause
  }
  const fallback = `${baseName(file.name) || "document"}-annotated`
  const name = outputNameFor(values.outputName, fallback)
  const bytes = await savePdf(output)
  return {
    primaryText: [
      `Added a note to ${pageLabel(selected)} of ${file.name} (${pageCount} pages).`,
      `Position: ${values.position.replaceAll("-", " ")} · ${values.fontSize} pt · background ${values.background ? "on" : "off"}.`,
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
    blocks: [
      B.file(name, "application/pdf", pdfFile(name, bytes)),
      B.stats([
        ["Pages annotated", String(selected.length)],
        ["Source pages", String(pageCount)],
        ["Position", values.position.replaceAll("-", " ")],
        ["Note length", `${values.text.length} characters`],
        ["Output", `${name} · ${formatBytes(bytes.length)}`],
      ]),
    ],
  }
}

/**
 * Field-described notes use pdf-lib only, so the worker lane can draw them.
 * The note is burned into the page rather than attached as a hideable PDF
 * comment; that is what makes it survive every reader and print.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not annotate this PDF", async () => {
      const file = input.files[0]
      if (file === undefined) throw new PdfInputError("Stage a PDF to annotate.")
      ctx.progress(20, "Drawing the note")
      const result = await annotate(file, input.values)
      ctx.progress(100, "Done")
      return result
    }),
})
