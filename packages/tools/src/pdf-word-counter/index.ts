import { B, defineJob, fmt } from "@liteutils/toolkit"
import { requirePdfFile } from "../_shared/pdf.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"
import { statisticsText, textStatistics } from "../_shared/textStats.ts"
import { meta } from "./meta.ts"

/**
 * Extracts the text layer page by page and applies the same counting rules as
 * Word Counter. The receipt and reading-time line are identical, with a page
 * header and per-page rows added on top.
 */
export default defineJob(meta, {
  runsIn: "main",
  inspect: async (file) => [{ label: "File", value: fmt.bytes(file.size) }],
  run: async (input, ctx) => {
    const source = input.files[0]
    if (source === undefined) throw new Error("Stage a PDF to count.")
    const file = requirePdfFile(source)
    const wpm = Math.max(1, input.values.wpm)
    const opened = await openPdf(file)
    try {
      ctx.progress(20, "Reading text")
      const pages = await extractPageText(opened.document)
      const pageStats = pages.map((page) => textStatistics(page.text, wpm))
      const totalText = pages.map((page) => page.text).join("\n\n")
      const totals = textStatistics(totalText, wpm)
      const pageLines = pageStats.map(
        (stats, index) =>
          `Page ${index + 1}: ${stats.words.toLocaleString("en-US")} words · ${stats.sentences} sentence${stats.sentences === 1 ? "" : "s"}`,
      )
      const text = [
        `PDF Word Counter · ${file.name}`,
        `Pages: ${pages.length}`,
        statisticsText(totals, wpm),
        "",
        ...pageLines,
      ].join("\n")
      ctx.progress(100, "Done")
      return {
        primaryText: text,
        blocks: [
          B.metric("Words", totals.words.toLocaleString("en-US"), {
            caption: `${pages.length} pages · ${totals.characters.toLocaleString("en-US")} characters`,
          }),
          B.stats([
            ["Pages", String(pages.length)],
            ["Characters", totals.characters.toLocaleString("en-US")],
            ["Without spaces", totals.charactersWithoutSpaces.toLocaleString("en-US")],
            ["Sentences", String(totals.sentences)],
            ["Paragraphs", String(totals.paragraphs)],
            ["Reading time", `${totals.readingTime} at ${wpm} wpm`],
          ]),
          B.table(
            ["Page", "Words", "Characters", "Sentences"],
            pageStats.map((stats, index) => [
              String(index + 1),
              stats.words.toLocaleString("en-US"),
              stats.characters.toLocaleString("en-US"),
              String(stats.sentences),
            ]),
          ),
          ...(totals.words === 0
            ? [
                B.notice(
                  "warn",
                  "No text layer found.",
                  "This PDF is probably a scan. OCR the document first, then count again.",
                ),
              ]
            : []),
          B.code("text", text, { fileName: "pdf-word-count.txt" }),
        ],
      }
    } finally {
      await closePdf(opened)
    }
  },
})
