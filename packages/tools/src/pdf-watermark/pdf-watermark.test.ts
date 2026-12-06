import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type WatermarkValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<WatermarkValues> = {}): WatermarkValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<WatermarkValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-watermark" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

describe("pdf-watermark", () => {
  it("declares a worker job with the legacy watermark fields", () => {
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
    expect(meta.fields.text).toMatchObject({ default: "DRAFT" })
    expect(meta.fields.angle).toMatchObject({ default: 45, min: -90, max: 90 })
    expect(meta.fields.opacity).toMatchObject({ default: 20, min: 1, max: 100 })
    expect(meta.fields.size).toMatchObject({ default: 64, min: 8, max: 300 })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Stamp")
    expect(meta.presets[0]?.slug).toBe("pdf-watermark")
    expect(meta.presets[0]?.name).toBe("Add Watermark")
  })

  it("stamps every page with the default DRAFT mark", async () => {
    const source = await makePdf("sample.pdf", 3)
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block.name).toBe("watermarked.pdf")
    expect(result.primaryText).toContain("Stamped “DRAFT” across 3 pages at 45° and 20% opacity.")
    expect(result.primaryText).toContain("Saved watermarked.pdf")

    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(isPdfBytes(bytes)).toBe(true)
    const watermarked = await PDFDocument.load(bytes)
    expect(watermarked.getPageCount()).toBe(3)
    expect(watermarked.getPage(0).getSize()).toEqual({ width: 300, height: 400 })
  })

  it("keeps a custom angle, opacity and output name", async () => {
    const source = await makePdf("report.pdf", 2)
    const result = await run([source], {
      text: "CONFIDENTIAL",
      angle: -30,
      opacity: 60,
      size: 48,
      outputName: "marked",
    })
    expect(fileBlockOf(result).name).toBe("marked.pdf")
    expect(result.primaryText).toContain(
      "Stamped “CONFIDENTIAL” across 2 pages at -30° and 60% opacity.",
    )
  })

  it("collapses internal whitespace like the frozen page", async () => {
    const source = await makePdf("sample.pdf", 1)
    const result = await run([source], { text: "  D  R A F T  " })
    expect(result.primaryText).toContain("Stamped “D R A F T” across 1 page")
  })

  it("returns a notice for empty text, missing files and non-PDFs", async () => {
    const source = await makePdf("sample.pdf", 1)
    const emptyText = await run([source], { text: "   " })
    expect(emptyText.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not stamp this PDF",
      body: "Add watermark text first.",
    })
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Stage a PDF to stamp.",
    })
    const notPdf = await run([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps the legacy text, angle, opacity, size, colour and name", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-watermark must map legacy options")
    expect(
      legacy(
        {
          text: "DRAFT",
          angle: "45",
          opacity: "20",
          size: "64",
          color: "#B23A2E",
          outputName: "watermarked.pdf",
        },
        "pdf-watermark",
      ),
    ).toEqual({
      text: "DRAFT",
      angle: 45,
      opacity: 20,
      size: 64,
      color: "#B23A2E",
      outputName: "watermarked.pdf",
    })
    expect(
      legacy(
        {
          text: "CONFIDENTIAL",
          angle: "-120",
          opacity: "0",
          size: "999",
          color: "1F3A68",
          outputName: "stamped.pdf",
        },
        "pdf-watermark",
      ),
    ).toEqual({
      text: "CONFIDENTIAL",
      angle: -90,
      opacity: 1,
      size: 300,
      color: "#1F3A68",
      outputName: "stamped.pdf",
    })
    expect(legacy({ color: "not a colour" }, "pdf-watermark")).toMatchObject({
      text: "DRAFT",
      color: "#B23A2E",
      outputName: "watermarked.pdf",
    })
  })
})
