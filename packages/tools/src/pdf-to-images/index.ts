import { B, defineJob, fmt } from "@liteutils/toolkit"
import {
  abortIfNeeded,
  baseName,
  inspectPdfPages,
  parsePageList,
  pageLabel,
  requirePdfFile,
} from "../_shared/pdf.ts"
import { canvasBlob, closePdf, openPdf, renderPdfPage } from "../_shared/pdfRender.ts"
import { meta } from "./meta.ts"

const PNG_MIME = "image/png"
const JPEG_MIME = "image/jpeg"
const WEBP_MIME = "image/webp"

/** Renders selected pages through pdf.js and encodes each canvas in turn. */
export default defineJob(meta, {
  runsIn: "main",
  inspect: inspectPdfPages,
  run: async (input, ctx) => {
    const source = input.files[0]
    if (source === undefined) throw new Error("Stage a PDF to render.")
    const file = requirePdfFile(source)
    const format =
      input.values.format === "jpeg" || input.values.format === "webp" ? input.values.format : "png"
    const dpi = input.values.dpi
    const quality = input.values.quality / 100
    const prefix =
      input.values.prefix
        .trim()
        .replace(/[^a-z0-9-_]+/giu, "-")
        .replace(/^-+|-+$/gu, "") || "page"
    const opened = await openPdf(file)
    try {
      const pages = parsePageList(input.values.pages, opened.document.numPages, true)
      if (pages.length > 200) {
        throw new Error(`That would render ${pages.length} images. Render fewer pages at once.`)
      }
      const digits = Math.max(2, String(opened.document.numPages).length)
      const base = baseName(file.name) || "document"
      const mime = format === "jpeg" ? JPEG_MIME : format === "webp" ? WEBP_MIME : PNG_MIME
      const extension = format === "jpeg" ? "jpg" : format === "webp" ? "webp" : "png"
      const files: File[] = []
      let totalBytes = 0
      for (const [index, page] of pages.entries()) {
        abortIfNeeded(ctx.signal)
        ctx.progress(
          Math.round((index / pages.length) * 90),
          `Rendering page ${page + 1} of ${opened.document.numPages}`,
        )
        const rendered = await renderPdfPage(opened.document, page + 1, dpi)
        const blob = await canvasBlob(rendered.canvas, mime, format === "png" ? undefined : quality)
        if (blob.type.length > 0 && blob.type !== mime) {
          throw new Error(`This browser encoded ${mime} as ${blob.type}. Try PNG instead.`)
        }
        const bytes = new Uint8Array(await blob.arrayBuffer())
        totalBytes += bytes.length
        const name = `${base}-${prefix}-${String(page + 1).padStart(digits, "0")}.${extension}`
        files.push(new File([bytes], name, { type: mime }))
      }
      ctx.progress(100, "Done")
      return {
        primaryText: [
          `Rendered ${pages.length} page${pages.length === 1 ? "" : "s"} from ${file.name} at ${Math.round(dpi)} DPI as ${format.toUpperCase()}.`,
          `${files.length} file${files.length === 1 ? "" : "s"} · ${fmt.bytes(totalBytes)} total · ${pageLabel(pages)}.`,
        ].join("\n"),
        blocks: [
          ...files.map((output) => B.file(output.name, output.type, output)),
          B.stats([
            ["Source", file.name],
            ["Pages", pageLabel(pages)],
            ["Format", format.toUpperCase()],
            ["Resolution", `${Math.round(dpi)} DPI`],
            ["Total", fmt.bytes(totalBytes)],
          ]),
        ],
      }
    } finally {
      await closePdf(opened)
    }
  },
})
