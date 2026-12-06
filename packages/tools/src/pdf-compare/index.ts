import { B, defineJob, fmt } from "@liteutils/toolkit"
import {
  outputNameFor,
  pdfFile,
  requirePdfFile,
  savePdf,
  withSuffix,
} from "../_shared/pdf.ts"
import {
  addPdfReportPages,
  canvasBytes,
  closePdf,
  comparePdfPages,
  comparisonCanvas,
  comparisonReportLines,
  extractPageText,
  openPdf,
  renderPdfPage,
} from "../_shared/pdfRender.ts"
import { meta } from "./meta.ts"

const PNG_MIME = "image/png"
const MAX_VISUAL_PAGES = 24

/** Builds the text report and, for the visual modes, page-image comparisons. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: async (file) => [{ label: "File", value: fmt.bytes(file.size) }],
  run: async (input, ctx) => {
    const firstSource = input.files[0]
    if (firstSource === undefined) throw new Error("Stage the first PDF to compare.")
    const firstFile = requirePdfFile(firstSource)
    const secondFile =
      input.files[1] === undefined ? undefined : requirePdfFile(input.files[1])
    const mode = input.values.mode
    const dpi = input.values.dpi
    const includeUnchanged = input.values.includeUnchanged
    const firstOpened = await openPdf(firstFile)
    let secondOpened: Awaited<ReturnType<typeof openPdf>> | undefined
    try {
      ctx.progress(10, "Reading text")
      if (secondFile !== undefined) secondOpened = await openPdf(secondFile)
      const firstPages = await extractPageText(firstOpened.document)
      const secondPages =
        secondOpened === undefined ? firstPages : await extractPageText(secondOpened.document)
      const statuses = comparePdfPages(firstPages, secondPages)
      const visualCandidates = statuses.filter(
        (status) => includeUnchanged || status.state !== "same",
      )
      const visualPages = mode === "summary" ? [] : visualCandidates.slice(0, MAX_VISUAL_PAGES)
      const reportLines = comparisonReportLines(
        firstFile,
        secondFile,
        firstPages,
        secondPages,
        statuses,
      )
      if (
        mode !== "summary" &&
        secondOpened !== undefined &&
        visualCandidates.length > visualPages.length
      ) {
        reportLines.push(
          "",
          `Visual pages are limited to the first ${MAX_VISUAL_PAGES}. Use Summary mode for the full text report.`,
        )
      }

      ctx.progress(35, "Building report")
      const { PDFDocument } = await import("pdf-lib")
      const output = await PDFDocument.create()
      await addPdfReportPages(output, "Paper Compare", reportLines)
      let visualPageCount = 0
      if (mode !== "summary" && secondOpened !== undefined) {
        const gap = 16
        for (const [index, status] of visualPages.entries()) {
          ctx.progress(
            45 + Math.round((index / Math.max(1, visualPages.length)) * 45),
            `Comparing page ${status.page}`,
          )
          const firstRendered =
            status.page <= firstPages.length
              ? await renderPdfPage(firstOpened.document, status.page, dpi)
              : undefined
          const secondRendered =
            secondOpened !== undefined && status.page <= secondPages.length
              ? await renderPdfPage(secondOpened.document, status.page, dpi)
              : undefined
          const comparison = comparisonCanvas(firstRendered, secondRendered, mode, gap)
          const png = await canvasBytes(comparison.canvas, PNG_MIME)
          const image = await output.embedPng(png)
          const width = (comparison.width * 72) / dpi
          const height = (comparison.height * 72) / dpi
          const page = output.addPage([width, height])
          page.drawImage(image, { x: 0, y: 0, width, height })
          visualPageCount += 1
        }
      }
      const name = outputNameFor(
        input.values.outputName,
        withSuffix(firstFile.name, "-comparison", "pdf"),
        "pdf",
      )
      const bytes = await savePdf(output)
      const changed = statuses.filter((status) => status.state === "changed")
      const added = statuses.filter((status) => status.state === "added")
      const removed = statuses.filter((status) => status.state === "removed")
      const noText = statuses.filter((status) => status.state === "no-text")
      const lines = [
        `Compared ${firstFile.name} (${firstPages.length} pages) with ${secondFile?.name ?? "itself"}.`,
        secondFile === undefined
          ? "Only one PDF was staged. Stage a second PDF to see real differences."
          : "",
        `Changed pages: ${changed.length === 0 ? "none" : changed.map((status) => status.page).join(", ")}.`,
        added.length > 0
          ? `Pages only in the second PDF: ${added.map((status) => status.page).join(", ")}.`
          : "",
        removed.length > 0
          ? `Pages only in the first PDF: ${removed.map((status) => status.page).join(", ")}.`
          : "",
        noText.length > 0
          ? `Pages without a text layer: ${noText.map((status) => status.page).join(", ")}. OCR is needed to compare them.`
          : "",
        mode === "summary"
          ? "Saved a summary report. Choose Side by side or Difference to include page images."
          : visualPageCount > 0
            ? `Saved a report plus ${visualPageCount} comparison page${visualPageCount === 1 ? "" : "s"}.`
            : "Saved a summary report. Stage a second PDF to build visual comparison pages.",
        `${name} · ${fmt.bytes(bytes.length)}`,
      ]
      if (input.files.length > 2) lines.push("Only the first two staged PDFs were compared.")
      ctx.progress(100, "Done")
      return {
        primaryText: lines.filter((line) => line.length > 0).join("\n"),
        blocks: [
          B.file(name, "application/pdf", pdfFile(name, bytes)),
          B.stats([
            ["First", `${firstFile.name} · ${firstPages.length} pages`],
            ["Second", secondFile === undefined ? "same PDF" : secondFile.name],
            ["Changed", String(changed.length)],
            ["Added / removed", `${added.length} / ${removed.length}`],
            ["Visual pages", String(visualPageCount)],
          ]),
        ],
      }
    } finally {
      await closePdf(secondOpened)
      await closePdf(firstOpened)
    }
  },
})
