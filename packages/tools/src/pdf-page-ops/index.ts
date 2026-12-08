import { B, defineJob, type Result, type ValuesOf } from "@liteutils/toolkit"
import {
  PdfInputError,
  baseName,
  catchPdfInput,
  inspectPdfPages,
  loadPdf,
  outputNameFor,
  pageLabel,
  parsePageList,
  pdfFile,
  requirePdfFile,
  savePdf,
} from "../_shared/pdf.ts"
import { meta } from "./meta.ts"

type PageValues = ValuesOf<typeof meta.fields>

const rotationOf = (angle: number): number => ((angle % 360) + 360) % 360

const normalizedName = (requested: string, file: File, suffix: string): string => {
  const fallback = `${baseName(file.name) || "document"}-${suffix}`
  return outputNameFor(requested, fallback)
}

const pageOrderFor = (
  mode: PageValues["mode"],
  pageCount: number,
  values: PageValues,
): ReadonlyArray<number> => {
  const all = Array.from({ length: pageCount }, (_, index) => index)
  if (mode === "reverse") return [...all].reverse()
  if (mode === "duplicate") {
    const selected = parsePageList(values.pages, pageCount, false)
    if (selected.length === 0) throw new PdfInputError("Choose at least one page to duplicate.")
    const order: number[] = []
    for (let page = 0; page < pageCount; page += 1) {
      order.push(page)
      if (values.placement === "after" && selected.includes(page)) {
        for (let copy = 1; copy < values.copies; copy += 1) order.push(page)
      }
    }
    if (values.placement === "end") {
      for (const page of selected) {
        for (let copy = 1; copy < values.copies; copy += 1) order.push(page)
      }
    }
    return order
  }
  return all
}

const describe = (
  mode: PageValues["mode"],
  file: File,
  pageCount: number,
  outputPages: number,
  selected: ReadonlyArray<number>,
  angle: number,
  values: PageValues,
): string => {
  if (mode === "rotate") {
    return `Rotated ${pageLabel(selected)} by ${angle}° in ${file.name} (${pageCount} pages). Saved ${outputPages} pages.`
  }
  if (mode === "reverse") {
    return `Reversed ${file.name} (${pageCount} pages); the last page is now first.`
  }
  return `Duplicated ${pageLabel(selected)} in ${file.name} (${pageCount} pages) with ${values.copies} copies each, ${
    values.placement === "after" ? "beside the original" : "at the end"
  }. Saved ${outputPages} pages.`
}

const transform = async (values: PageValues, file: File): Promise<Result> => {
  const source = await loadPdf(requirePdfFile(file))
  const pageCount = source.getPageCount()
  if (pageCount === 0) throw new PdfInputError("This PDF has no pages.")
  const mode = values.mode
  const selected =
    mode === "rotate"
      ? parsePageList(values.pages, pageCount, true)
      : mode === "duplicate"
        ? parsePageList(values.pages, pageCount, false)
        : []
  if ((mode === "rotate" || mode === "duplicate") && selected.length === 0) {
    throw new PdfInputError("Choose at least one page.")
  }
  const angle = Number.parseInt(values.angle, 10)
  if (mode === "rotate" && !Number.isInteger(angle)) {
    throw new PdfInputError("Choose 90, 180 or 270 degrees.")
  }
  const order = pageOrderFor(mode, pageCount, values)
  if (order.length === 0) throw new PdfInputError("The result would have no pages.")
  const { PDFDocument, degrees } = await import("pdf-lib")
  const output = await PDFDocument.create()
  const copied = await output.copyPages(source, [...order])
  for (const [index, page] of copied.entries()) {
    output.addPage(page)
    if (mode === "rotate" && selected.includes(order[index] ?? -1)) {
      const current = page.getRotation().angle
      page.setRotation(degrees(rotationOf(current + angle)))
    }
  }
  const fallback = normalizedName(
    values.outputName,
    file,
    mode === "rotate" ? "rotated" : mode === "reverse" ? "reversed" : "duplicated",
  )
  const bytes = await savePdf(output)
  const stats = [
    ["Source pages", String(pageCount)],
    ["Output pages", String(output.getPageCount())],
    [
      "Operation",
      mode === "rotate" ? `Rotate ${angle}°` : mode === "reverse" ? "Reverse" : "Duplicate",
    ],
  ] as const
  const table =
    mode === "duplicate"
      ? B.table(
          ["Output page", "Source page"],
          order.map((page, index) => [String(index + 1), String(page + 1)]),
          { title: "Page order" },
        )
      : null
  return {
    primaryText: describe(mode, file, pageCount, output.getPageCount(), selected, angle, values),
    blocks: [
      B.file(fallback, "application/pdf", pdfFile(fallback, bytes)),
      B.stats([...stats]),
      ...(table === null ? [] : [table]),
    ],
  }
}

/**
 * Pure pdf-lib page copying, so the worker lane can run it. Rotation is added
 * to the page's existing turn rather than replacing it; duplication keeps the
 * source pages in their original places unless the visitor asks for a run at
 * the end.
 */
export default defineJob(meta, {
  runsIn: "worker",
  inspect: inspectPdfPages,
  run: (input, ctx) =>
    catchPdfInput(ctx.signal, "Could not change these pages", async () => {
      const file = input.files[0]
      if (file === undefined) throw new PdfInputError("Stage a PDF to change.")
      ctx.progress(20, "Copying pages")
      const result = await transform(input.values, file)
      ctx.progress(100, "Done")
      return result
    }),
})
