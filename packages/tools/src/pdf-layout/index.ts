import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import type { PDFDocument, PDFPage } from "pdf-lib"
import { meta } from "./meta.ts"
import {
  abortIfNeeded,
  catchPdfInput,
  clamp,
  formatBytes,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pdfFile,
  pdfInputError,
  requirePdfFile,
  savePdf,
  withSuffix,
} from "../_shared/pdf.ts"
import {
  bookletOrder,
  mmToPt,
  nupBoxes,
  nupGrid,
  paperSize,
  placementFor,
  visualSize,
  type Box,
  type FitMode,
  type Orientation,
  type PagesPerSheet,
  type PaperId,
} from "./layout.ts"

type LayoutValues = ValuesOf<typeof meta.fields>

const oneFile = (files: ReadonlyArray<File>): File => {
  if (files.length === 0) return pdfInputError("Stage a PDF first.")
  if (files.length > 1) {
    pdfInputError("This operation takes one PDF. Remove the extra files and try again.")
  }
  return files[0] as File
}

const twoFiles = (files: ReadonlyArray<File>): readonly [File, File] => {
  if (files.length < 2) {
    return pdfInputError("Stage two PDFs: the front scan first and the back scan second.")
  }
  if (files.length > 2) {
    return pdfInputError("Interleave exactly two PDFs: the front scan and the back scan.")
  }
  return [files[0] as File, files[1] as File]
}

const orientationFor = (
  requested: LayoutValues["orientation"],
  perSheet: PagesPerSheet,
): Orientation => {
  if (requested === "portrait" || requested === "landscape") return requested
  return perSheet === 2 ? "landscape" : "portrait"
}

const sourceSize = (page: PDFPage) => {
  const box = page.getCropBox()
  return { width: box.width, height: box.height, rotation: page.getRotation().angle }
}

const drawSourcePage = async (
  output: PDFDocument,
  target: PDFPage,
  sourcePage: PDFPage,
  box: Box,
  fit: FitMode,
  pdf: typeof import("pdf-lib"),
): Promise<void> => {
  const crop = sourcePage.getCropBox()
  const embedded = await output.embedPage(sourcePage, {
    left: crop.x,
    bottom: crop.y,
    right: crop.x + crop.width,
    top: crop.y + crop.height,
  })
  const placement = placementFor(sourceSize(sourcePage), box, fit)
  target.drawPage(embedded, {
    x: placement.x,
    y: placement.y,
    xScale: placement.xScale,
    yScale: placement.yScale,
    rotate: pdf.degrees(placement.rotation),
  })
}

const booklet = async (
  file: File,
  values: LayoutValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const pdf = await import("pdf-lib")
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  if (pageCount === 0) pdfInputError("This PDF has no pages to impose.")
  const paper = values.paper as PaperId
  const sheet = paperSize(paper, "landscape")
  const margin = mmToPt(clamp(values.margin, 0, 50))
  const gutter = mmToPt(clamp(values.gutter, 0, 30))
  const boxes = nupBoxes(sheet, 2, 1, margin, gutter)
  const order = bookletOrder(pageCount)
  const output = await pdf.PDFDocument.create()
  for (let index = 0; index < order.length; index += 4) {
    abortIfNeeded(signal)
    progress(10 + Math.round((index / order.length) * 80), `Imposing sheet ${index / 4 + 1}`)
    const front = output.addPage([sheet.width, sheet.height])
    const back = output.addPage([sheet.width, sheet.height])
    const slots = [front, back]
    for (let side = 0; side < 2; side += 1) {
      for (let column = 0; column < 2; column += 1) {
        const sourcePage = order[index + side * 2 + column]
        if (sourcePage === null || sourcePage === undefined) continue
        const box = boxes[column]
        if (box === undefined) continue
        const page = slots[side]
        if (page === undefined) continue
        await drawSourcePage(output, page, source.getPage(sourcePage - 1), box, "contain", pdf)
      }
    }
  }
  progress(94, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(values.outputName, withSuffix(file.name, "-booklet", "pdf"), "pdf")
  const bytes = await savePdf(output)
  progress(100, "Done")
  const sheets = order.length / 4
  const padded = order.length - pageCount
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Imposed ${file.name} (${pageCount} pages) as a ${sheets}-sheet booklet in ${name}.`,
      `${paper.toUpperCase()} landscape · ${formatBytes(bytes.length)}.`,
      padded === 0
        ? "No blank pages were needed."
        : `${padded} blank page${padded === 1 ? "" : "s"} ${padded === 1 ? "was" : "were"} added to complete the final fold.`,
      "Print double-sided and flip on the short edge.",
    ].join("\n"),
  }
}

const crop = async (
  file: File,
  values: LayoutValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const document = await loadPdf(requirePdfFile(file))
  const pageCount = document.getPageCount()
  if (pageCount === 0) pdfInputError("This PDF has no pages to crop.")
  const top = mmToPt(clamp(values.cropTop, 0, 500))
  const right = mmToPt(clamp(values.cropRight, 0, 500))
  const bottom = mmToPt(clamp(values.cropBottom, 0, 500))
  const left = mmToPt(clamp(values.cropLeft, 0, 500))
  for (let index = 0; index < pageCount; index += 1) {
    abortIfNeeded(signal)
    progress(10 + Math.round((index / pageCount) * 80), `Cropping page ${index + 1}`)
    const page = document.getPage(index)
    const box = page.getCropBox()
    if (left + right >= box.width || top + bottom >= box.height) {
      pdfInputError(
        `The crop removes all of page ${index + 1}. Use smaller values or keep the original.`,
      )
    }
    const width = box.width - left - right
    const height = box.height - top - bottom
    page.setMediaBox(box.x + left, box.y + bottom, width, height)
    page.setCropBox(box.x + left, box.y + bottom, width, height)
  }
  progress(94, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(values.outputName, withSuffix(file.name, "-cropped", "pdf"), "pdf")
  const bytes = await savePdf(document)
  progress(100, "Done")
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Cropped ${pageCount} page${pageCount === 1 ? "" : "s"} of ${file.name} by ${values.cropTop} mm top, ${values.cropRight} mm right, ${values.cropBottom} mm bottom and ${values.cropLeft} mm left.`,
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
  }
}

const interleave = async (
  files: ReadonlyArray<File>,
  values: LayoutValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const [frontFile, backFile] = twoFiles(files)
  const pdf = await import("pdf-lib")
  progress(8, `Reading ${frontFile.name}`)
  const fronts = await loadPdf(requirePdfFile(frontFile))
  progress(20, `Reading ${backFile.name}`)
  const backs = await loadPdf(requirePdfFile(backFile))
  const frontPages = fronts.getPageIndices()
  const backPages = backs.getPageIndices()
  if (values.backOrder === "reverse") backPages.reverse()
  if (frontPages.length === 0 || backPages.length === 0) {
    pdfInputError("Both scans need at least one page.")
  }
  const output = await pdf.PDFDocument.create()
  const total = Math.max(frontPages.length, backPages.length)
  for (let index = 0; index < total; index += 1) {
    abortIfNeeded(signal)
    progress(25 + Math.round((index / total) * 65), `Pairing page ${index + 1}`)
    const front = frontPages[index]
    if (front !== undefined) {
      const [page] = await output.copyPages(fronts, [front])
      if (page !== undefined) output.addPage(page)
    }
    const back = backPages[index]
    if (back !== undefined) {
      const [page] = await output.copyPages(backs, [back])
      if (page !== undefined) output.addPage(page)
    }
  }
  progress(94, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(
    values.outputName,
    withSuffix(frontFile.name, "-interleaved", "pdf"),
    "pdf",
  )
  const bytes = await savePdf(output)
  progress(100, "Done")
  const pages = frontPages.length + backPages.length
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Interleaved ${frontFile.name} and ${backFile.name} into ${name}.`,
      `${pages} page${pages === 1 ? "" : "s"} · ${formatBytes(bytes.length)}.`,
      values.backOrder === "reverse"
        ? "The second scan was read in reverse order before pairing."
        : "The second scan was read in its original order.",
    ].join("\n"),
  }
}

const margins = async (
  file: File,
  values: LayoutValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const pdf = await import("pdf-lib")
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  if (pageCount === 0) pdfInputError("This PDF has no pages to pad.")
  const margin = mmToPt(clamp(values.margin, 0, 50))
  const output = await pdf.PDFDocument.create()
  for (let index = 0; index < pageCount; index += 1) {
    abortIfNeeded(signal)
    progress(10 + Math.round((index / pageCount) * 80), `Padding page ${index + 1}`)
    const page = source.getPage(index)
    const visual = visualSize(sourceSize(page))
    const sheet = output.addPage([visual.width + margin * 2, visual.height + margin * 2])
    const embedded = await output.embedPage(page)
    const placement = placementFor(
      sourceSize(page),
      {
        x: margin,
        y: margin,
        width: visual.width,
        height: visual.height,
      },
      "stretch",
    )
    sheet.drawPage(embedded, {
      x: placement.x,
      y: placement.y,
      xScale: placement.xScale,
      yScale: placement.yScale,
      rotate: pdf.degrees(placement.rotation),
    })
  }
  progress(94, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(values.outputName, withSuffix(file.name, "-margins", "pdf"), "pdf")
  const bytes = await savePdf(output)
  progress(100, "Done")
  const mm = Math.round(values.margin)
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Added ${mm} mm of white space around all ${pageCount} page${pageCount === 1 ? "" : "s"} of ${file.name}.`,
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
  }
}

const nup = async (
  file: File,
  values: LayoutValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const pdf = await import("pdf-lib")
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  if (pageCount === 0) pdfInputError("This PDF has no pages to place.")
  const requested = Number(values.perSheet)
  if (requested !== 2 && requested !== 4 && requested !== 6 && requested !== 9) {
    pdfInputError("Choose 2, 4, 6 or 9 pages per sheet.")
  }
  const perSheet = requested as PagesPerSheet
  const orientation = orientationFor(values.orientation, perSheet)
  const sheet = paperSize(values.paper as PaperId, orientation)
  const margin = mmToPt(clamp(values.margin, 0, 50))
  const gutter = mmToPt(clamp(values.gutter, 0, 30))
  const grid = nupGrid(perSheet, orientation)
  let boxes: ReadonlyArray<Box>
  try {
    boxes = nupBoxes(sheet, grid.columns, grid.rows, margin, gutter)
  } catch {
    return pdfInputError("The margin and gutter are too large for this paper. Reduce one of them.")
  }
  const output = await pdf.PDFDocument.create()
  const sheets = Math.ceil(pageCount / perSheet)
  for (let sheetIndex = 0; sheetIndex < sheets; sheetIndex += 1) {
    abortIfNeeded(signal)
    progress(10 + Math.round((sheetIndex / sheets) * 80), `Placing sheet ${sheetIndex + 1}`)
    const target = output.addPage([sheet.width, sheet.height])
    for (let slot = 0; slot < perSheet; slot += 1) {
      const pageIndex = sheetIndex * perSheet + slot
      if (pageIndex >= pageCount) break
      const box = boxes[slot]
      if (box === undefined) continue
      await drawSourcePage(output, target, source.getPage(pageIndex), box, "contain", pdf)
    }
  }
  progress(94, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(values.outputName, withSuffix(file.name, "-n-up", "pdf"), "pdf")
  const bytes = await savePdf(output)
  progress(100, "Done")
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Placed ${pageCount} page${pageCount === 1 ? "" : "s"} of ${file.name} on ${sheets} ${values.paper.toUpperCase()} ${orientation} sheet${sheets === 1 ? "" : "s"}.`,
      `${perSheet} per sheet · ${formatBytes(bytes.length)}.`,
    ].join("\n"),
  }
}

const resize = async (
  file: File,
  values: LayoutValues,
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  const pdf = await import("pdf-lib")
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  if (pageCount === 0) pdfInputError("This PDF has no pages to resize.")
  const paper = values.paper as PaperId
  const orientation =
    values.orientation === "auto" ? "portrait" : (values.orientation as Orientation)
  const sheet = paperSize(paper, orientation)
  const fit = values.fit as FitMode
  const output = await pdf.PDFDocument.create()
  for (let index = 0; index < pageCount; index += 1) {
    abortIfNeeded(signal)
    progress(10 + Math.round((index / pageCount) * 80), `Resizing page ${index + 1}`)
    const page = source.getPage(index)
    const target = output.addPage([sheet.width, sheet.height])
    const embedded = await output.embedPage(page)
    const placement = placementFor(
      sourceSize(page),
      {
        x: 0,
        y: 0,
        width: sheet.width,
        height: sheet.height,
      },
      fit,
    )
    target.drawPage(embedded, {
      x: placement.x,
      y: placement.y,
      xScale: placement.xScale,
      yScale: placement.yScale,
      rotate: pdf.degrees(placement.rotation),
    })
  }
  progress(94, "Writing PDF")
  abortIfNeeded(signal)
  const name = outputNameFor(values.outputName, withSuffix(file.name, "-resized", "pdf"), "pdf")
  const bytes = await savePdf(output)
  progress(100, "Done")
  return {
    blocks: [B.file(name, "application/pdf", pdfFile(name, bytes))],
    primaryText: [
      `Resized all ${pageCount} page${pageCount === 1 ? "" : "s"} of ${file.name} to ${paper.toUpperCase()} ${orientation}.`,
      `${values.fit === "stretch" ? "Pages were stretched to fill the sheet." : "Pages were fitted inside the sheet with their proportions kept."}`,
      `Saved ${name} (${formatBytes(bytes.length)}).`,
    ].join("\n"),
  }
}

const layout = async (
  input: {
    readonly files: ReadonlyArray<File>
    readonly values: LayoutValues
  },
  progress: (pct: number, stage: string) => void,
  signal: AbortSignal,
): Promise<Result> => {
  switch (input.values.mode) {
    case "booklet":
      return booklet(oneFile(input.files), input.values, progress, signal)
    case "crop":
      return crop(oneFile(input.files), input.values, progress, signal)
    case "alternate":
      return interleave(input.files, input.values, progress, signal)
    case "margins":
      return margins(oneFile(input.files), input.values, progress, signal)
    case "nup":
      return nup(oneFile(input.files), input.values, progress, signal)
    case "resize":
      return resize(oneFile(input.files), input.values, progress, signal)
    default:
      return pdfInputError("Choose an operation first.")
  }
}

/**
 * Pure pdf-lib page geometry, so the pooled worker job path can run it.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not arrange this PDF", async () =>
      layout(input, ctx.progress, ctx.signal),
    ),
})
