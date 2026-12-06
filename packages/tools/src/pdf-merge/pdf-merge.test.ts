import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type MergeValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<MergeValues> = {}): MergeValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<MergeValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-merge" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("pdf-merge", () => {
  it("declares a worker job that produces one PDF", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Merge")
    expect(meta.presets[0]?.slug).toBe("pdf-merge")
    expect(meta.presets[0]?.name).toBe("Merge PDF")
  })

  it("merges PDFs in staging order and keeps the legacy summary", async () => {
    const first = await makePdf("cover.pdf", 1, "Cover")
    const second = await makePdf("report.pdf", 2, "Report")
    const result = await run([first, second])
    const block = fileBlockOf(result)

    expect(block.name).toBe("merged.pdf")
    expect(block.mime).toBe("application/pdf")
    expect(result.primaryText).toContain("Merged 2 PDFs into merged.pdf.")
    expect(result.primaryText).toContain("cover.pdf (1 page) + report.pdf (2 pages)")
    expect(result.primaryText).toContain("3 pages ·")

    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(isPdfBytes(bytes)).toBe(true)
    const merged = await PDFDocument.load(bytes)
    expect(merged.getPageCount()).toBe(3)
  })

  it("copies a single PDF and honours a custom output name", async () => {
    const source = await makePdf("single.pdf", 1)
    const result = await run([source], { outputName: "archive copy" })
    const block = fileBlockOf(result)
    expect(block.name).toBe("archive copy.pdf")
    expect(result.primaryText).toContain("Only one PDF was staged")
    expect(result.primaryText).toContain("archive copy.pdf")

    const blank = await run([source], { outputName: "  " })
    expect(fileBlockOf(blank).name).toBe("merged.pdf")
  })

  it("returns a notice for non-PDF or missing input instead of throwing", async () => {
    const notPdf = await run([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not merge these PDFs",
    })
    expect(notPdf.blocks[0]).toMatchObject({
      body: "notes.txt is not a PDF. Stage a PDF file and try again.",
    })

    const empty = await run([])
    expect(empty.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage at least one PDF to merge.",
    })
  })

  it("maps the legacy output-name option", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-merge must map legacy options")
    expect(legacy({ outputName: "merged.pdf" }, "pdf-merge")).toEqual({
      outputName: "merged.pdf",
    })
    expect(legacy({ outputName: "contract bundle" }, "pdf-merge")).toEqual({
      outputName: "contract bundle",
    })
    expect(legacy({}, "pdf-merge")).toEqual({ outputName: "merged.pdf" })
  })
})
