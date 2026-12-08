import { describe, expect, it } from "vitest"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  exportEditedPdf,
  type EditorNote,
  type EditorPageEntry,
} from "../_shared/pdfEditorExport.ts"
import { isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"

const page = (id: string, sourcePage: number, rotation = 0): EditorPageEntry => ({
  id,
  sourcePage,
  rotation,
})

const note = (pageId: string, overrides: Partial<EditorNote> = {}): EditorNote => ({
  id: `n-${pageId}`,
  pageId,
  x: 0.1,
  y: 0.8,
  text: "Reviewed",
  fontSize: 14,
  color: "#B42318",
  background: true,
  ...overrides,
})

describe("pdf-editor", () => {
  it("declares an interactive workspace with no batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.chain).toBe(false)
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(Object.hasOwn(meta, "produces")).toBe(false)
    expect(definition.batch).toBeUndefined()
    expect(typeof definition.component).toBe("function")
    expect(meta.sample).toBe("pdf")
  })

  it("ships the inventory preset with complete copy", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-editor", "PDF Editor", "pdf"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
    expect(preset?.defaults).toMatchObject({ outputName: "edited.pdf", noteText: "Reviewed" })
  })

  it("exports the visible page order, extra rotation and notes", async () => {
    const result = await exportEditedPdf(
      await makePdf("report.pdf", 2),
      [page("a", 1), page("b", 0, 90), page("c", 1)],
      [note("a"), note("c", { x: 0.5, y: 0.5, text: "Middle" })],
      "edited.pdf",
      () => undefined,
      new AbortController().signal,
    )
    const block = result.blocks.find((candidate) => candidate.kind === "file")
    if (block?.kind !== "file") throw new Error("the result has no file block")
    expect(block.name).toBe("edited.pdf")
    expect(isPdfBytes(new Uint8Array(await block.data.arrayBuffer()))).toBe(true)
    const document = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
    expect(document.getPageCount()).toBe(3)
    expect(document.getPage(1)?.getRotation().angle).toBe(90)
    expect(result.primaryText).toContain("Exported 3 pages from report.pdf with 2 notes.")

    const file = new File([block.data], block.name, { type: block.mime })
    const opened = await openPdf(file)
    try {
      const texts = await extractPageText(opened.document)
      expect(texts[0]?.text).toContain("Reviewed")
      expect(texts[1]?.text).not.toContain("Reviewed")
      expect(texts[2]?.text).toContain("Middle")
    } finally {
      await closePdf(opened)
    }
  })

  it("ignores notes whose page card is gone", async () => {
    const result = await exportEditedPdf(
      await makePdf("report.pdf", 1),
      [page("a", 0)],
      [note("missing", { text: "Not drawn" })],
      "",
      () => undefined,
      new AbortController().signal,
    )
    expect(result.primaryText).toContain("with 0 notes")
    expect(result.blocks[0]).toMatchObject({ kind: "file", name: "report-edited.pdf" })
  })

  it("rejects an empty page list and an out-of-range source page", async () => {
    const source = await makePdf("report.pdf", 2)
    await expect(
      exportEditedPdf(source, [], [], "edited.pdf", () => undefined, new AbortController().signal),
    ).rejects.toThrow(/Keep at least one page/u)
    await expect(
      exportEditedPdf(
        source,
        [page("bad", 9)],
        [],
        "edited.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/outside this 2-page PDF/u)
    await expect(
      exportEditedPdf(
        textFile(),
        [page("a", 0)],
        [],
        "edited.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/not a PDF/u)
  })

  it("returns a clear error for text the built-in font cannot draw", async () => {
    await expect(
      exportEditedPdf(
        await makePdf("report.pdf", 1),
        [page("a", 0)],
        [note("a", { text: "✓" })],
        "edited.pdf",
        () => undefined,
        new AbortController().signal,
      ),
    ).rejects.toThrow(/plain Latin text/u)
  })
})
