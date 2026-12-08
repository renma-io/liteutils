import { B, defineJob, type Result } from "@liteutils/toolkit"
import {
  PdfInputError,
  catchPdfInput,
  ensureExtension,
  inspectPdfPages,
  parsePageList,
  requirePdfFile,
} from "../_shared/pdf.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"
import { wordList } from "../_shared/textStats.ts"
import { meta } from "./meta.ts"

const fileNameFor = (requested: string): string => ensureExtension(requested, "txt")

const textFor = (
  pages: ReadonlyArray<{ readonly page: number; readonly text: string }>,
  separator: "blank" | "form-feed" | "page-label" | "none",
  trim: boolean,
): string => {
  const cleaned = pages.map((page) => ({
    page: page.page,
    text: trim ? page.text.trim() : page.text,
  }))
  if (separator === "page-label") {
    return cleaned.map((page) => `--- Page ${page.page} ---\n${page.text}`).join("\n\n")
  }
  const joiner = separator === "form-feed" ? "\f" : separator === "none" ? "\n" : "\n\n"
  return cleaned.map((page) => page.text).join(joiner)
}

const extract = async (
  file: File,
  pages: string,
  separator: "blank" | "form-feed" | "page-label" | "none",
  trim: boolean,
  outputName: string,
): Promise<Result> => {
  let opened
  try {
    opened = await openPdf(file)
  } catch (cause) {
    if (cause instanceof Error) throw new PdfInputError(cause.message)
    throw cause
  }
  try {
    const selected = parsePageList(pages, opened.document.numPages, true)
    const extracted = await extractPageText(opened.document)
    const chosen = selected.map((index) => ({
      page: index + 1,
      text: extracted[index]?.text ?? "",
    }))
    const text = textFor(chosen, separator, trim)
    if (text.trim().length === 0) {
      return {
        blocks: [
          B.notice(
            "warn",
            "No text layer found.",
            "This PDF is probably a scan or the selected pages are empty. OCR the document first, then extract the text.",
          ),
        ],
        primaryText: "",
      }
    }
    const emptyPages = chosen
      .filter((page) => page.text.trim().length === 0)
      .map((page) => page.page)
    const name = fileNameFor(outputName)
    return {
      primaryText: text,
      blocks: [
        B.code("text", text, { fileName: name }),
        B.stats([
          ["Pages extracted", String(chosen.length)],
          ["Characters", text.length.toLocaleString("en-US")],
          ["Words", wordList(text).length.toLocaleString("en-US")],
          [
            "Separator",
            separator === "blank"
              ? "Blank line"
              : separator === "form-feed"
                ? "Form feed"
                : separator === "page-label"
                  ? "Page labels"
                  : "None",
          ],
        ]),
        ...(emptyPages.length === 0
          ? []
          : [
              B.notice(
                "info",
                `${emptyPages.length} page${emptyPages.length === 1 ? "" : "s"} had no text`,
                `Page ${emptyPages.join(", ")} produced no text layer. Scanned pages need OCR before they can be extracted.`,
              ),
            ]),
      ],
    }
  } finally {
    await closePdf(opened)
  }
}

/**
 * pdf.js needs its browser worker setup, so this job runs on the main thread
 * like PDF Word Counter. The result is text, not a file, which keeps it
 * chainable into text tools and recipes.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not extract text from this PDF", async () => {
      const source = input.files[0]
      if (source === undefined) throw new PdfInputError("Stage a PDF to extract.")
      const file = requirePdfFile(source)
      ctx.progress(15, "Reading the text layer")
      const result = await extract(
        file,
        input.values.pages,
        input.values.separator,
        input.values.trim,
        input.values.outputName,
      )
      ctx.progress(100, "Done")
      return result
    }),
})
