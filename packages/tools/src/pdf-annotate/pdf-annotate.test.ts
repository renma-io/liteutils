import { describe, expect, it } from "vitest"
import { decodeValues, type Result, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"
import { wrappedNoteLines } from "../_shared/pdfAnnotation.ts"
import { PDFDocument, StandardFonts } from "pdf-lib"

type Values = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<Values> = {}): Values => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<Values> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-annotate" }, context())

const fileBlockOf = (result: Result) => {
  const block = result.blocks.find((candidate) => candidate.kind === "file")
  if (block?.kind !== "file") throw new Error("the result has no file block")
  return block
}

const pageTexts = async (result: Result): Promise<ReadonlyArray<string>> => {
  const block = fileBlockOf(result)
  const file = new File([block.data], block.name, { type: block.mime })
  const opened = await openPdf(file)
  try {
    return (await extractPageText(opened.document)).map((page) => page.text)
  } finally {
    await closePdf(opened)
  }
}

describe("pdf-annotate", () => {
  it("declares a worker job with a PDF output", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.primaryAction).toBe("Add note")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-annotate", "PDF Annotator", "pdf"],
    ])
    expect(meta.presets[0]?.description.length).toBeGreaterThanOrEqual(20)
    expect(meta.presets[0]?.description.length).toBeLessThanOrEqual(120)
    expect(meta.presets[0]?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(meta.presets[0]?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(meta.presets[0]?.copy.howTo).toHaveLength(3)
  })

  it("draws the note on the selected pages only", async () => {
    const result = await run([await makePdf("report.pdf", 3)], {
      text: "Reviewed by Ada",
      position: "bottom-right",
      pages: "1, 3",
      fontSize: 18,
      color: "#B42318",
      background: true,
      outputName: "marked.pdf",
    })
    const block = fileBlockOf(result)
    expect(block.name).toBe("marked.pdf")
    expect(isPdfBytes(new Uint8Array(await block.data.arrayBuffer()))).toBe(true)
    expect(result.primaryText).toContain("Added a note to pages 1, 3 of report.pdf (3 pages).")
    expect(result.primaryText).toContain("Position: bottom right · 18 pt")
    const texts = await pageTexts(result)
    expect(texts[0]).toContain("Reviewed by Ada")
    expect(texts[1]).not.toContain("Reviewed by Ada")
    expect(texts[2]).toContain("Reviewed by Ada")
  })

  it("wraps a long note and keeps every line", async () => {
    const long = "This note is deliberately long enough to wrap across several lines on the page."
    const result = await run([await makePdf("report.pdf", 1)], { text: long, pages: "1" })
    const texts = await pageTexts(result)
    expect(texts[0]).toContain("deliberately")
    expect(texts[0]).toContain("several lines")
  })

  it("uses the requested output name and the input fallback", async () => {
    const named = await run([await makePdf("report.pdf", 1)], { outputName: "note" })
    expect(fileBlockOf(named).name).toBe("note.pdf")
    const fallback = await run([await makePdf("report.pdf", 1)], { outputName: "" })
    expect(fileBlockOf(fallback).name).toBe("report-annotated.pdf")
  })

  it("returns notices for empty text, a bad range, a non-PDF and unsupported characters", async () => {
    const empty = await run([await makePdf("report.pdf", 1)], { text: "  " })
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const outside = await run([await makePdf("report.pdf", 2)], { pages: "9" })
    expect(outside.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const wrong = await run([textFile()])
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const odd = await run([await makePdf("report.pdf", 1)], { text: "✓" })
    expect(odd.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("wraps a sentence by the measured width", async () => {
    const document = await PDFDocument.create()
    const font = await document.embedFont(StandardFonts.Helvetica)
    const lines = wrappedNoteLines(font, "one two three four five six seven", 12, 60)
    expect(lines.length).toBeGreaterThan(1)
    expect(lines.join(" ")).toBe("one two three four five six seven")
  })
})
