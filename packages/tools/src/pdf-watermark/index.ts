import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  clamp,
  formatBytes,
  hexColor,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
  withSuffix,
} from "../_shared/pdf.ts"

type WatermarkValues = ValuesOf<typeof meta.fields>

const stamp = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: WatermarkValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const file = input.files[0] ?? pdfInputError("Stage a PDF to stamp.")
  const text = input.values.text.replace(/\s+/gu, " ").trim()
  if (text.length === 0) pdfInputError("Add watermark text first.")
  progress(10, `Reading ${file.name}`)
  const document = await loadPdf(requirePdfFile(file))
  const { StandardFonts, degrees, rgb } = await import("pdf-lib")
  const font = await document.embedFont(StandardFonts.HelveticaBold)
  const color = hexColor(input.values.color, "#B23A2E")
  const ink = rgb(color.r / 255, color.g / 255, color.b / 255)
  const opacity = clamp(input.values.opacity, 1, 100) / 100
  const angle = clamp(input.values.angle, -90, 90)
  const requestedSize = clamp(input.values.size, 8, 300)
  const radians = (angle * Math.PI) / 180
  const pages = document.getPages()
  let fitted = 0
  for (const [index, page] of pages.entries()) {
    abortIfNeeded(signal)
    progress(
      20 + Math.round((index / Math.max(1, pages.length)) * 65),
      `Stamping page ${index + 1}`,
    )
    const { width, height } = page.getSize()
    let size = requestedSize
    let textWidth = font.widthOfTextAtSize(text, size)
    let textHeight = font.heightAtSize(size)
    while (size > 8) {
      const boxWidth =
        Math.abs(textWidth * Math.cos(radians)) + Math.abs(textHeight * Math.sin(radians))
      const boxHeight =
        Math.abs(textWidth * Math.sin(radians)) + Math.abs(textHeight * Math.cos(radians))
      if (boxWidth <= width * 0.9 && boxHeight <= height * 0.9) break
      size *= 0.92
      textWidth = font.widthOfTextAtSize(text, size)
      textHeight = font.heightAtSize(size)
    }
    if (size < requestedSize) fitted += 1
    const x = width / 2 - (textWidth / 2) * Math.cos(radians) + (textHeight / 2) * Math.sin(radians)
    const y =
      height / 2 - (textWidth / 2) * Math.sin(radians) - (textHeight / 2) * Math.cos(radians)
    page.drawText(text, { x, y, size, font, color: ink, opacity, rotate: degrees(angle) })
  }
  progress(92, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(
    input.values.outputName,
    withSuffix(file.name, "-watermark", "pdf"),
    "pdf",
  )
  const bytes = await savePdf(document)
  progress(100, "Done")
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Stamped “${text}” across ${pages.length} page${pages.length === 1 ? "" : "s"} at ${Math.round(angle)}° and ${Math.round(opacity * 100)}% opacity.`,
      ...(fitted > 0
        ? [
            `The text was scaled down on ${fitted} page${fitted === 1 ? "" : "s"} to keep it inside the page.`,
          ]
        : []),
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
  }
}

/**
 * Standard-font stamping needs no canvas, so the pooled worker can run it.
 * The fit loop, placement and angle math are copied from the frozen page.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not stamp this PDF", async () =>
      stamp(input, ctx.progress, ctx.signal),
    ),
})
