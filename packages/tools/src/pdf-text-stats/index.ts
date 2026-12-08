import { B, defineJob, type Result } from "@liteutils/toolkit"
import {
  inspectPdfPages,
  parsePageList,
  PdfInputError,
  catchPdfInput,
  requirePdfFile,
} from "../_shared/pdf.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"
import { escapeHtml } from "../_shared/markdown.ts"
import { meta } from "./meta.ts"

const paragraphBlocks = (text: string): string[] => {
  const normalized = text.replace(/\r\n?/gu, "\n").trim()
  if (normalized.length === 0) return []
  return normalized
    .split(/\n[ \t]*\n/u)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => line.length > 0)
        .join(" "),
    )
    .filter((block) => block.length > 0)
}

const lineBlocks = (text: string): string[] =>
  text
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0)

const sectionFor = (
  page: number,
  text: string,
  layout: "paragraphs" | "lines",
  headings: boolean,
): string => {
  const blocks =
    layout === "lines"
      ? lineBlocks(text).map((line) => `<p class="pdf-line">${escapeHtml(line)}</p>`)
      : paragraphBlocks(text).map((block) => `<p>${escapeHtml(block)}</p>`)
  const heading = headings ? `<h2>Page ${page}</h2>` : ""
  return `<section class="pdf-page" data-page="${page}">${heading}${blocks.join("")}</section>`
}

const htmlFor = async (
  file: File,
  values: {
    readonly pages: string
    readonly layout: "paragraphs" | "lines"
    readonly headings: boolean
    readonly includeEmpty: boolean
  },
): Promise<Result> => {
  let opened
  try {
    opened = await openPdf(file)
  } catch (cause) {
    if (cause instanceof Error) throw new PdfInputError(cause.message)
    throw cause
  }
  try {
    const pageCount = opened.document.numPages
    const selected = parsePageList(values.pages, pageCount, true)
    const extracted = await extractPageText(opened.document)
    const sections: string[] = []
    let characters = 0
    for (const index of selected) {
      const text = extracted[index]?.text ?? ""
      characters += text.length
      if (text.trim().length === 0 && !values.includeEmpty) continue
      sections.push(sectionFor(index + 1, text, values.layout, values.headings))
    }
    if (sections.length === 0) {
      return {
        blocks: [
          B.notice(
            "warn",
            "No text layer found.",
            "This PDF is probably a scan or every selected page is empty. OCR the document first, then convert it.",
          ),
        ],
        primaryText: "",
      }
    }
    const html = `<article class="pdf-document">\n${sections.join("\n")}\n</article>`
    const name = file.name.replace(/\.[^.]+$/u, "") || "document"
    return {
      primaryText: html,
      blocks: [
        B.html(html),
        B.stats([
          ["Pages converted", String(sections.length)],
          ["Selected pages", String(selected.length)],
          ["Characters", characters.toLocaleString("en-US")],
          ["Output", `${html.length.toLocaleString("en-US")} HTML characters`],
        ]),
        B.code("html", html, { fileName: `${name}.html` }),
      ],
    }
  } finally {
    await closePdf(opened)
  }
}

/**
 * pdf.js text extraction needs the browser-facing worker setup, so this job
 * stays on the main thread like the word counter beside it. The HTML is built
 * from escaped text only; nothing from the PDF is trusted as markup.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not convert this PDF", async () => {
      const source = input.files[0]
      if (source === undefined) throw new PdfInputError("Stage a PDF to convert.")
      const file = requirePdfFile(source)
      ctx.progress(15, "Reading the text layer")
      const result = await htmlFor(file, input.values)
      ctx.progress(100, "Done")
      return result
    }),
})
