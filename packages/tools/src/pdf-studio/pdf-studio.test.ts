import { describe, expect, it } from "vitest"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { exportStudioPdf, type StudioPageEntry } from "../_shared/pdfStudioExport.ts"
import { isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"

const entry = (id: string, fileId: string, sourcePage: number, rotation = 0): StudioPageEntry => ({
  id,
  fileId,
  sourcePage,
  rotation,
})

describe("pdf-studio", () => {
  it("declares a multi-file workspace with no batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: true,
      min: 1,
      max: 20,
    })
    expect(Object.hasOwn(meta, "produces")).toBe(false)
    expect(definition.batch).toBeUndefined()
    expect(typeof definition.component).toBe("function")
    expect(meta.sample).toBe("pdf")
  })

  it("ships the inventory preset with complete copy", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-studio", "PDF Studio", "pdf"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
    expect(preset?.defaults).toEqual({ outputName: "studio.pdf" })
  })

  it("combines pages from several PDFs in the visible order", async () => {
    const first = await makePdf("first.pdf", 2, "First")
    const second = await makePdf("second.pdf", 2, "Second")
    const result = await exportStudioPdf(
      [
        { id: "first", file: first },
        { id: "second", file: second },
      ],
      [entry("a", "first", 0), entry("b", "second", 1), entry("c", "first", 1, 90)],
      "studio.pdf",
      () => undefined,
      new AbortController().signal,
    )
    const block = result.blocks.find((candidate) => candidate.kind === "file")
    if (block?.kind !== "file") throw new Error("the result has no file block")
    expect(block.name).toBe("studio.pdf")
    expect(isPdfBytes(new Uint8Array(await block.data.arrayBuffer()))).toBe(true)
    const document = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
    expect(document.getPageCount()).toBe(3)
    expect(document.getPage(2)?.getRotation().angle).toBe(90)
    expect(result.primaryText).toContain("Combined 3 pages from 2 PDFs into studio.pdf.")
    expect(result.primaryText).toContain("4 source pages were available")

    const file = new File([block.data], block.name, { type: block.mime })
    const opened = await openPdf(file)
    try {
      const texts = await extractPageText(opened.document)
      expect(texts[0]?.text).toContain("First page 1")
      expect(texts[1]?.text).toContain("Second page 2")
      expect(texts[2]?.text).toContain("First page 2")
    } finally {
      await closePdf(opened)
    }
  })

  it("falls back to the first input name", async () => {
    const result = await exportStudioPdf(
      [{ id: "a", file: await makePdf("notes.pdf", 1) }],
      [entry("a", "a", 0)],
      "",
      () => undefined,
      new AbortController().signal,
    )
    expect(result.blocks[0]).toMatchObject({ kind: "file", name: "notes-studio.pdf" })
  })

  it("rejects empty input, empty pages, an unknown source and a bad page", async () => {
    const source = await makePdf("notes.pdf", 1)
    await expect(
      exportStudioPdf([], [], "studio.pdf", () => undefined, new AbortController().signal),
    ).rejects.toThrow(/at least one PDF/u)
    await expect(
      exportStudioPdf(
        [{ id: "a", file: source }],
        [],
        "studio.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/Keep at least one page/u)
    await expect(
      exportStudioPdf(
        [{ id: "a", file: source }],
        [entry("x", "missing", 0)],
        "studio.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/no longer available/u)
    await expect(
      exportStudioPdf(
        [{ id: "a", file: source }],
        [entry("x", "a", 4)],
        "studio.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/outside a 1-page source PDF/u)
    await expect(
      exportStudioPdf(
        [{ id: "a", file: textFile() }],
        [entry("x", "a", 0)],
        "studio.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/not a PDF/u)
  })
})
