import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type SplitValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SplitValues> = {}): SplitValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<SplitValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-split" }, context())

const filesOf = (
  result: Awaited<ReturnType<typeof run>>,
): ReadonlyArray<{ readonly name: string; readonly data: Blob }> =>
  result.blocks.flatMap((block) =>
    block.kind === "file" ? [{ name: block.name, data: block.data }] : [],
  )

const pageCounts = async (
  files: ReadonlyArray<{ readonly data: Blob }>,
): Promise<ReadonlyArray<number>> =>
  Promise.all(
    files.map(async (file) => {
      const document = await PDFDocument.load(new Uint8Array(await file.data.arrayBuffer()))
      return document.getPageCount()
    }),
  )

describe("pdf-split", () => {
  it("declares a worker job that produces many PDFs", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "many" })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Split")
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["pdf-split", "Split PDF", "pdf", []],
      ["pdf-extract", "Extract Pages", "pdf", []],
      ["pdf-extract-odd-even", "Extract Odd or Even Pages", "pdf", []],
      ["pdf-delete-blank", "Remove Pages by Range", "pdf", []],
      ["pdf-delete-pages", "Delete Pages", "pdf", []],
    ])
    expect(meta.presets.find((preset) => preset.slug === "pdf-extract")).toMatchObject({
      locked: { mode: "extract" },
    })
    expect(meta.presets.find((preset) => preset.slug === "pdf-extract-odd-even")).toMatchObject({
      locked: { mode: "odd-even" },
    })
    expect(meta.presets.find((preset) => preset.slug === "pdf-delete-blank")).toMatchObject({
      locked: { mode: "remove" },
    })
    expect(meta.presets.find((preset) => preset.slug === "pdf-delete-pages")).toMatchObject({
      locked: { mode: "remove" },
      defaults: { mode: "remove", ranges: "1" },
    })
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
  })

  it("splits the legacy default ranges into named files", async () => {
    const source = await makePdf("sample.pdf", 3)
    const result = await run([source])
    const files = filesOf(result)

    expect(files.map((file) => file.name)).toEqual(["sample-pages-1-2.pdf", "sample-page-3.pdf"])
    expect(await pageCounts(files)).toEqual([2, 1])
    expect(result.primaryText).toContain("Split sample.pdf (3 pages) into 2 PDFs:")
    expect(result.primaryText).toContain("- sample-pages-1-2.pdf — pages 1-2 (2 pages)")
    expect(result.primaryText).toContain("- sample-page-3.pdf — page 3 (1 page)")
    const bytes = new Uint8Array(await files[0]!.data.arrayBuffer())
    expect(isPdfBytes(bytes)).toBe(true)
  })

  it("splits every page and every N pages", async () => {
    const source = await makePdf("report.pdf", 5)
    const each = await run([source], { mode: "each" })
    expect(filesOf(each).map((file) => file.name)).toEqual([
      "report-page-1.pdf",
      "report-page-2.pdf",
      "report-page-3.pdf",
      "report-page-4.pdf",
      "report-page-5.pdf",
    ])

    const chunks = await run([source], { mode: "chunks", chunkSize: 2 })
    const chunkFiles = filesOf(chunks)
    expect(chunkFiles.map((file) => file.name)).toEqual([
      "report-pages-1-2.pdf",
      "report-pages-3-4.pdf",
      "report-page-5.pdf",
    ])
    expect(await pageCounts(chunkFiles)).toEqual([2, 2, 1])
  })

  it("extracts one merged PDF, deduplicating repeated pages", async () => {
    const source = await makePdf("report.pdf", 6)
    const result = await run([source], { mode: "extract", ranges: "1-2, 2, 5" })
    const files = filesOf(result)
    expect(files.map((file) => file.name)).toEqual(["report-pages-1-2-5.pdf"])
    expect(await pageCounts(files)).toEqual([3])
    expect(result.primaryText).toContain("Extracted pages 1, 2, 5 from report.pdf (6 pages)")
  })

  it("extracts odd and even pages into named files", async () => {
    const source = await makePdf("scan.pdf", 5)
    const odd = await run([source], { mode: "odd-even", parity: "odd" })
    const oddFiles = filesOf(odd)
    expect(oddFiles.map((file) => file.name)).toEqual(["scan-odd-pages.pdf"])
    expect(await pageCounts(oddFiles)).toEqual([3])
    expect(odd.primaryText).toContain("Extracted odd pages from scan.pdf (5 pages)")

    const even = await run([source], { mode: "odd-even", parity: "even" })
    expect(filesOf(even).map((file) => file.name)).toEqual(["scan-even-pages.pdf"])
    expect(await pageCounts(filesOf(even))).toEqual([2])

    const onePageEven = await run([await makePdf("one.pdf", 1)], {
      mode: "odd-even",
      parity: "even",
    })
    expect(onePageEven.blocks[0]).toMatchObject({
      kind: "notice",
      body: "This PDF has no even pages.",
    })
  })

  it("removes page ranges and refuses to empty the document", async () => {
    const source = await makePdf("report.pdf", 5)
    const result = await run([source], { mode: "remove", ranges: "1-2" })
    const files = filesOf(result)
    expect(files.map((file) => file.name)).toEqual(["report-pages-3-5.pdf"])
    expect(await pageCounts(files)).toEqual([3])
    expect(result.primaryText).toContain("Removed pages 1-2 from report.pdf (5 pages)")

    const everything = await run([source], { mode: "remove", ranges: "all" })
    expect(everything.blocks[0]).toMatchObject({
      kind: "notice",
      body: "That would remove every page. Leave at least one page in the PDF.",
    })
  })

  it("deletes the pages named by the Delete Pages preset", async () => {
    const source = await makePdf("handbook.pdf", 4)
    const result = await run([source], { mode: "remove", ranges: "2, 4" })
    const files = filesOf(result)
    expect(files.map((file) => file.name)).toEqual(["handbook-pages-1-3.pdf"])
    expect(await pageCounts(files)).toEqual([2])
    expect(result.primaryText).toContain("Removed pages 2, 4 from handbook.pdf (4 pages)")
  })

  it("keeps repeated page groups from overwriting each other", async () => {
    const source = await makePdf("repeat.pdf", 2)
    const result = await run([source], { ranges: "1, 1" })
    expect(filesOf(result).map((file) => file.name)).toEqual([
      "repeat-page-1.pdf",
      "repeat-page-1-2.pdf",
    ])
  })

  it("returns a notice for bad ranges, non-PDFs and missing input", async () => {
    const source = await makePdf("sample.pdf", 2)
    const range = await run([source], { ranges: "9-10" })
    expect(range.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not split this PDF",
      body: "Page 9 is outside this 2-page PDF.",
    })

    const notPdf = await run([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const empty = await run([])
    expect(empty.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF to split.",
    })
  })

  it("maps the legacy split options", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-split must map legacy options")
    expect(legacy({ mode: "ranges", ranges: "1-2, 3", chunkSize: "2" }, "pdf-split")).toEqual({
      mode: "ranges",
      ranges: "1-2, 3",
      parity: "odd",
      chunkSize: 2,
    })
    expect(legacy({ mode: "chunks", ranges: "4-8", chunkSize: "7.9" }, "pdf-split")).toEqual({
      mode: "chunks",
      ranges: "4-8",
      parity: "odd",
      chunkSize: 7,
    })
    expect(legacy({ mode: "sideways", chunkSize: "0" }, "pdf-split")).toEqual({
      mode: "ranges",
      ranges: "1-2, 3",
      parity: "odd",
      chunkSize: 1,
    })
  })
})
