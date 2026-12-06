import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type PageNumberValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<PageNumberValues> = {}): PageNumberValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<PageNumberValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-page-numbers" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("pdf-page-numbers", () => {
  it("declares a worker job with the legacy fields and defaults", () => {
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
    expect(meta.fields.format).toMatchObject({ default: "Page {page} of {pages}" })
    expect(meta.fields.position).toMatchObject({ default: "bottom-center" })
    expect(meta.fields.startPage).toMatchObject({ default: 1, min: 1 })
    expect(meta.fields.startNumber).toMatchObject({ default: 1, min: 0 })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Number")
    expect(meta.presets[0]?.slug).toBe("pdf-page-numbers")
    expect(meta.presets[0]?.name).toBe("Add Page Numbers")
  })

  it("numbers every page with the default format", async () => {
    const source = await makePdf("sample.pdf", 3)
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block.name).toBe("numbered.pdf")
    expect(result.primaryText).toContain("Numbered 3 of 3 pages from page 1.")
    expect(result.primaryText).toContain("First label: “Page 1 of 3” at bottom center.")

    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(isPdfBytes(bytes)).toBe(true)
    const numbered = await PDFDocument.load(bytes)
    expect(numbered.getPageCount()).toBe(3)
  })

  it("skips a cover and starts the count where asked", async () => {
    const source = await makePdf("report.pdf", 3)
    const result = await run([source], {
      format: "{page}/{pages}",
      position: "top-right",
      startPage: 2,
      startNumber: 5,
    })
    expect(result.primaryText).toContain("Numbered 2 of 3 pages from page 2 starting at 5.")
    expect(result.primaryText).toContain("First label: “5/3” at top right.")
    expect(fileBlockOf(result).name).toBe("numbered.pdf")
  })

  it("returns a notice for bad start pages, formats and input", async () => {
    const source = await makePdf("sample.pdf", 3)
    const outOfRange = await run([source], { startPage: 9 })
    expect(outOfRange.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not number this PDF",
      body: "Start page 9 is outside this 3-page PDF.",
    })

    const noPlaceholder = await run([source], { format: "Page" })
    expect(noPlaceholder.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Use {page} or {pages} in the format.",
    })

    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({ kind: "notice", body: "Stage a PDF to number." })

    const notPdf = await run([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps the legacy format, position, numbers, colour and name", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-page-numbers must map legacy options")
    expect(
      legacy(
        {
          format: "Page {page} of {pages}",
          position: "bottom-center",
          startPage: "1",
          startNumber: "1",
          fontSize: "10",
          margin: "24",
          color: "#211D17",
          outputName: "numbered.pdf",
        },
        "pdf-page-numbers",
      ),
    ).toEqual({
      format: "Page {page} of {pages}",
      position: "bottom-center",
      startPage: 1,
      startNumber: 1,
      fontSize: 10,
      margin: 24,
      color: "#211D17",
      outputName: "numbered.pdf",
    })
    expect(
      legacy(
        {
          format: "{page}/{pages}",
          position: "top-left",
          startPage: "2.9",
          startNumber: "-4",
          fontSize: "50",
          margin: "-1",
          color: "2A9D8F",
          outputName: "paged.pdf",
        },
        "pdf-page-numbers",
      ),
    ).toEqual({
      format: "{page}/{pages}",
      position: "top-left",
      startPage: 2,
      startNumber: 0,
      fontSize: 36,
      margin: 0,
      color: "#2A9D8F",
      outputName: "paged.pdf",
    })
    expect(legacy({ position: "middle" }, "pdf-page-numbers")).toMatchObject({
      position: "bottom-center",
      format: "Page {page} of {pages}",
      fontSize: 10,
      margin: 24,
    })
  })
})
