import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument, StandardFonts } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type CompressValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<CompressValues> = {}): CompressValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<CompressValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-compress" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

const titledPdf = async (name: string, title: string): Promise<File> => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  document.setTitle(title)
  document.setAuthor("Liteutils")
  const page = document.addPage([300, 400])
  page.drawText("Compress me", { x: 32, y: 320, size: 14, font })
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })
}

describe("pdf-compress", () => {
  it("declares a worker job with the legacy levels", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.fields.level).toMatchObject({
      type: "choice",
      default: "balanced",
    })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Compress")
    expect(meta.presets[0]?.slug).toBe("pdf-compress")
    expect(meta.presets[0]?.name).toBe("Compress PDF")
  })

  it("keeps document info in balanced mode", async () => {
    const source = await titledPdf("report.pdf", "Quarterly report")
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block.name).toBe("compressed.pdf")
    expect(result.primaryText).toContain("Compressed report.pdf:")
    expect(result.primaryText).toContain("Document info was kept.")

    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(isPdfBytes(bytes)).toBe(true)
    const compressed = await PDFDocument.load(bytes)
    expect(compressed.getPageCount()).toBe(1)
    expect(compressed.getTitle()).toBe("Quarterly report")
  })

  it("clears document info in smallest mode and honours a custom name", async () => {
    const source = await titledPdf("report.pdf", "Quarterly report")
    const result = await run([source], { level: "smallest", outputName: "lean copy" })
    const block = fileBlockOf(result)
    expect(block.name).toBe("lean copy.pdf")
    expect(result.primaryText).toContain("Document info was removed.")

    const compressed = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
    expect(compressed.getTitle() ?? "").toBe("")
    expect(compressed.getAuthor() ?? "").toBe("")
  })

  it("falls back to the frozen compressed name when the field is blank", async () => {
    const source = await makePdf("chapter.pdf", 1)
    const result = await run([source], { outputName: "  " })
    expect(fileBlockOf(result).name).toBe("chapter-compressed.pdf")
  })

  it("returns a notice for missing, empty and non-PDF input", async () => {
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF to compress.",
    })

    const empty = await run([new File([], "empty.pdf", { type: "application/pdf" })])
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", body: "empty.pdf is empty." })

    const notPdf = await run([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps the legacy level and output name", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-compress must map legacy options")
    expect(legacy({ level: "balanced", outputName: "compressed.pdf" }, "pdf-compress")).toEqual({
      level: "balanced",
      outputName: "compressed.pdf",
    })
    expect(legacy({ level: "smallest", outputName: "lean.pdf" }, "pdf-compress")).toEqual({
      level: "smallest",
      outputName: "lean.pdf",
    })
    expect(legacy({ level: "maximum" }, "pdf-compress")).toEqual({
      level: "balanced",
      outputName: "compressed.pdf",
    })
  })
})
