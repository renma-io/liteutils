import { B, fmt, type Result } from "@liteutils/toolkit"
import { abortIfNeeded, requirePdfFile } from "../_shared/pdf.ts"
import { canvasBlob, closePdf, openPdf, renderPdfPage } from "../_shared/pdfRender.ts"

export const MIN_DPI = 36
export const MAX_DPI = 600

export const clampDpi = (value: number): number =>
  Math.min(MAX_DPI, Math.max(MIN_DPI, Math.round(value)))

export const pageFor = (value: number, pageCount: number): number =>
  Math.min(Math.max(1, pageCount), Math.max(1, Math.round(value)))

export const previewDpi = (zoomPercent: number): number =>
  clampDpi(72 * (Math.max(25, Math.min(300, zoomPercent)) / 100))

export const pngName = (value: string, fallback = "page.png"): string => {
  const cleaned = value.trim().replace(/[/\\]+/gu, "-")
  const candidate = cleaned.length > 0 ? cleaned : fallback
  return /\.png$/iu.test(candidate) ? candidate : `${candidate}.png`
}

export interface ViewerPage {
  readonly page: number
  readonly pages: number
  readonly width: number
  readonly height: number
  readonly url: string
  readonly mime: string
}

/**
 * Render one page and hand back an object URL for the workspace preview. The
 * caller owns the URL and revokes the previous one when it changes.
 */
export const renderPreview = async (
  document: Awaited<ReturnType<typeof openPdf>>["document"],
  page: number,
  zoomPercent: number,
): Promise<ViewerPage> => {
  const rendered = await renderPdfPage(document, page, previewDpi(zoomPercent))
  const blob = await canvasBlob(rendered.canvas, "image/png")
  return {
    page,
    pages: document.numPages,
    width: rendered.width,
    height: rendered.height,
    url: URL.createObjectURL(blob),
    mime: "image/png",
  }
}

export const exportPage = async (
  file: File,
  page: number,
  dpi: number,
  outputName: string,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  requirePdfFile(file)
  abortIfNeeded(signal)
  progress(8, `Opening ${file.name}`)
  const opened = await openPdf(file)
  try {
    const target = pageFor(page, opened.document.numPages)
    abortIfNeeded(signal)
    progress(35, `Rendering page ${target} of ${opened.document.numPages}`)
    const rendered = await renderPdfPage(opened.document, target, clampDpi(dpi))
    abortIfNeeded(signal)
    progress(80, "Writing PNG")
    const blob = await canvasBlob(rendered.canvas, "image/png")
    const name = pngName(outputName)
    const output = new File([blob], name, { type: "image/png" })
    progress(100, "Done")
    return {
      primaryText: [
        `Rendered page ${target} of ${file.name} to ${name}.`,
        `${rendered.width} × ${rendered.height} px · ${clampDpi(dpi)} DPI · ${fmt.bytes(output.size)}`,
        "The PDF is unchanged; the PNG is a local raster of the page.",
      ].join("\n"),
      blocks: [
        B.file(name, "image/png", output),
        B.stats([
          ["Source", file.name],
          ["Page", `${target} of ${opened.document.numPages}`],
          ["Pixels", `${rendered.width} × ${rendered.height}`],
          ["Resolution", `${clampDpi(dpi)} DPI`],
          ["Output", `${name} · ${fmt.bytes(output.size)}`],
        ]),
      ],
    }
  } finally {
    await closePdf(opened)
  }
}
