import { describe, expect, it } from "vitest"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, makePdf, makePng, textFile } from "../_shared/pdfFixtures.ts"

type InspectorValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<InspectorValues> = {}): InspectorValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = (file: File, overrides: Partial<InspectorValues> = {}) =>
  definition.run(
    { files: [file], values: values(overrides), presetSlug: "pdf-inspector" },
    context(),
  )

const runText = (files: ReadonlyArray<File>, overrides: Partial<InspectorValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-inspector" }, context())

const reportPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.setTitle("Quarterly report")
  document.setAuthor("Ada Lovelace")
  document.setSubject("Local analysis")
  document.setKeywords(["finance", "quarterly"])
  document.setCreator("Liteutils test")
  document.setProducer("pdf-lib")
  document.setCreationDate(new Date("2026-01-02T03:04:05Z"))
  document.setModificationDate(new Date("2026-02-03T04:05:06Z"))
  const font = await document.embedFont(StandardFonts.Helvetica)
  const pngFile = makePng()
  const png = await document.embedPng(new Uint8Array(await pngFile.arrayBuffer()))
  for (let index = 0; index < 3; index += 1) {
    const page = document.addPage([300, 400])
    page.drawText(`Report page ${index + 1}`, { x: 32, y: 340, size: 16, font })
    page.drawImage(png, { x: 32, y: 200, width: 32, height: 32 })
  }
  const bytes = await document.save()
  return new File([new Uint8Array(bytes)], "report.pdf", { type: "application/pdf" })
}

describe("pdf-inspector", () => {
  it("covers the two assigned inventory rows and leaves the cleaner to a file-producing implementation", () => {
    expect(meta.id).toBe("pdf-inspector")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "pdf-inspector",
      "pdf-size-analyzer",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual(["PDF Metadata", "PDF Size Analyzer"])
    expect(meta.presets.map((preset) => preset.locked?.view)).toEqual(["metadata", "size"])
    expect(meta.produces).toEqual({ type: "text", format: "json" })
    // The inventory's pdf-remove-metadata row is intentionally absent: it
    // returns a PDF file, which one text `produces` contract cannot declare.
    expect(meta.presets.some((preset) => preset.slug === "pdf-remove-metadata")).toBe(false)
  })

  it("reads the document information and page summary as JSON", async () => {
    const result = await run(await reportPdf())
    const first = result.blocks[0]
    expect(first?.kind).toBe("code")
    const parsed = JSON.parse(result.primaryText ?? "{}") as {
      file: { name: string; version?: string; bytes: number }
      pages: { count: number; sizes: ReadonlyArray<{ count: number }> }
      metadata: Record<string, string>
      features: { tagged: boolean; attachments: number }
    }
    expect(parsed.file.name).toBe("report.pdf")
    expect(parsed.file.version).toBe("1.7")
    expect(parsed.pages.count).toBe(3)
    expect(parsed.pages.sizes).toEqual([
      { width: 300, height: 400, orientation: "portrait", count: 3 },
    ])
    expect(parsed.metadata).toMatchObject({
      title: "Quarterly report",
      author: "Ada Lovelace",
      subject: "Local analysis",
      keywords: "finance quarterly",
      creator: "Liteutils test",
      producer: "pdf-lib",
      creationDate: "2026-01-02T03:04:05.000Z",
      modificationDate: "2026-02-03T04:05:06.000Z",
    })
    expect(parsed.features.tagged).toBe(false)
    expect(parsed.features.attachments).toBe(0)
    const stats = result.blocks.find((block) => block.kind === "stats")
    if (stats?.kind !== "stats") throw new Error("missing stats")
    expect(stats.items).toContainEqual({ label: "Pages", value: "3" })
  })

  it("breaks the file size down without decoding the streams", async () => {
    const file = await reportPdf()
    const result = await run(file, { view: "size" })
    const first = result.blocks[0]
    expect(first).toMatchObject({ kind: "metric", label: "File size" })
    const parsed = JSON.parse(result.primaryText ?? "{}") as {
      file: { bytes: number }
      pages: number
      streams: ReadonlyArray<{ key: string; bytes: number; percent: number }>
      fileOverhead: number
    }
    expect(parsed.file.bytes).toBe(file.size)
    expect(parsed.pages).toBe(3)
    expect(parsed.streams.some((part) => part.key === "images" && part.bytes > 0)).toBe(true)
    expect(parsed.streams.some((part) => part.key === "content" && part.bytes > 0)).toBe(true)
    expect(parsed.fileOverhead).toBeGreaterThanOrEqual(0)
    const table = result.blocks.find((block) => block.kind === "table")
    if (table?.kind !== "table") throw new Error("missing table")
    expect(table.columns.map((column) => column.label)).toEqual(["Part", "Bytes", "Share"])
    expect(table.rows.some((row) => row[0] === "Images")).toBe(true)
  })

  it("returns notices for a missing file, a non-PDF and a sample with no metadata", async () => {
    const missing = await runText([])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF to inspect.",
    })

    const notPdf = await runText([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const sparse = await run(await makePdf("sparse.pdf", 1))
    const parsed = JSON.parse(sparse.primaryText ?? "{}") as {
      pages: { count: number }
      warnings: ReadonlyArray<string>
    }
    expect(parsed.pages.count).toBe(1)
    expect(Array.isArray(parsed.warnings)).toBe(true)
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
