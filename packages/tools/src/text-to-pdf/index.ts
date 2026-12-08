import { B, defineCompute, type FileBlock } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { renderPdf } from "./pdf.ts"
import { documentText, estimatedPages, parseDocument } from "./text.ts"

const SOURCE_LABEL: Readonly<Record<string, string>> = {
  text: "Plain text",
  markdown: "Markdown",
  html: "HTML",
}

const PAGE_LABEL: Readonly<Record<string, string>> = {
  a4: "A4",
  letter: "US Letter",
}

const PDF_NAME = /\.pdf$/iu

export const pdfFileName = (value: string, fallback = "document.pdf"): string => {
  const cleaned = value.trim().replace(/[/\\]+/gu, "-")
  if (cleaned.length === 0) return fallback
  return PDF_NAME.test(cleaned) ? cleaned : `${cleaned}.pdf`
}

const pageDimensions = (pageSize: string): readonly [number, number] =>
  pageSize === "letter" ? [612, 792] : [595.28, 841.89]

export default defineCompute(meta, {
  compute: (values) => {
    const parsed = parseDocument(values.source, values.text)
    if (parsed.characters === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add something to convert.",
            "Paste text, Markdown or an HTML snippet, or drop a text file.",
          ),
        ],
      }
    }
    const [width, height] = pageDimensions(values.pageSize)
    const printableWidth = Math.max(80, width - values.margin * 2)
    const charactersPerLine = Math.max(12, Math.floor(printableWidth / (values.fontSize * 0.52)))
    const linesPerPage = Math.max(
      4,
      Math.floor((height - values.margin * 2) / (values.fontSize * 1.42)),
    )
    const pages = estimatedPages(parsed, charactersPerLine, linesPerPage)
    const headings = parsed.lines.filter((line) => line.style.startsWith("heading")).length
    return {
      primaryText: documentText(parsed),
      blocks: [
        B.metric("Document", `${pages} ${pages === 1 ? "page" : "pages"}`, {
          caption: `${parsed.words} words · ${PAGE_LABEL[values.pageSize] ?? "A4"} · ${values.fontSize} pt`,
        }),
        B.stats([
          ["Source", SOURCE_LABEL[values.source] ?? "Text"],
          ["Words", String(parsed.words)],
          ["Lines", String(parsed.lines.length)],
          ["Headings", String(headings)],
          ["Page", `${PAGE_LABEL[values.pageSize] ?? "A4"} · ${values.fontSize} pt`],
          ["Margin", `${values.margin} pt`],
        ]),
        B.text(documentText(parsed), { fileName: "preview.txt" }),
        B.notice(
          "info",
          "Download the PDF when the preview looks right.",
          "The preview is the exact text that goes into the document; long lines wrap to the printable width in the PDF.",
        ),
      ],
    }
  },
  actions: {
    pdf: {
      label: "Download PDF",
      run: async (values): Promise<FileBlock> => {
        const parsed = parseDocument(values.source, values.text)
        if (parsed.characters === 0) {
          throw new Error("Add something to convert before downloading a PDF.")
        }
        const rendered = await renderPdf(parsed, {
          pageSize: values.pageSize,
          fontSize: values.fontSize,
          margin: values.margin,
          pageNumbers: values.pageNumbers,
          title: values.title,
        })
        const name = pdfFileName(values.outputName)
        const buffer = new ArrayBuffer(rendered.bytes.length)
        new Uint8Array(buffer).set(rendered.bytes)
        return B.file(name, "application/pdf", new Blob([buffer], { type: "application/pdf" }), {
          caption: `${rendered.pages} ${rendered.pages === 1 ? "page" : "pages"}${rendered.replacedCharacters > 0 ? ` · ${rendered.replacedCharacters} character(s) mapped to the PDF font set` : ""}`,
        })
      },
    },
  },
})
