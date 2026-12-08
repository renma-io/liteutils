import { describe, expect, it } from "vitest"
import { PDFDocument } from "pdf-lib"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type Values = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<Values> = {}): Values => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<Values> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-to-html" }, context())

const blankPdf = async (name = "blank.pdf"): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([300, 400])
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })
}

describe("pdf-text-stats", () => {
  it("declares one html preset on the main thread", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "html" })
    expect(meta.primaryAction).toBe("Convert to HTML")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-to-html", "PDF to HTML", "pdf"],
    ])
    expect(meta.presets[0]?.description.length).toBeGreaterThanOrEqual(20)
    expect(meta.presets[0]?.description.length).toBeLessThanOrEqual(120)
    expect(meta.presets[0]?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(meta.presets[0]?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(meta.presets[0]?.copy.howTo).toHaveLength(3)
  })

  it("writes one escaped section per page", async () => {
    const result = await run([await makePdf("notes.pdf", 2)])
    expect(result.primaryText).toContain('<article class="pdf-document">')
    expect(result.primaryText).toContain("<h2>Page 1</h2>")
    expect(result.primaryText).toContain("<h2>Page 2</h2>")
    expect(result.primaryText).toContain("Liteutils page 1")
    expect(result.primaryText).toContain("Liteutils page 2")
    expect(result.primaryText).not.toContain("<script")
    expect(result.blocks[0]?.kind).toBe("html")
    expect(result.blocks.some((block) => block.kind === "code")).toBe(true)
    expect(result.blocks.some((block) => block.kind === "stats")).toBe(true)
  })

  it("honours a page subset and keeps only the selected section", async () => {
    const result = await run([await makePdf("report.pdf", 3)], { pages: "2" })
    expect(result.primaryText).toContain("Page 2")
    expect(result.primaryText).not.toContain("Page 1")
    expect(result.primaryText).not.toContain("Page 3")
    expect(result.primaryText).toContain("Liteutils page 2")
  })

  it("can keep one line per row and drop page headings", async () => {
    const result = await run([await makePdf("report.pdf", 1)], {
      layout: "lines",
      headings: false,
    })
    expect(result.primaryText).not.toContain("<h2>")
    expect(result.primaryText).toContain('<p class="pdf-line">Liteutils page 1</p>')
  })

  it("returns a notice for a scan with no text layer", async () => {
    const result = await run([await blankPdf()])
    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "warn" })
    expect(result.primaryText).toBe("")
  })

  it("returns a notice for a bad page range and a non-PDF", async () => {
    const outside = await run([await makePdf("report.pdf", 2)], { pages: "7" })
    expect(outside.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const wrongType = await run([textFile()])
    expect(wrongType.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("escapes markup-like text from the PDF instead of trusting it", async () => {
    const document = await PDFDocument.create()
    const { StandardFonts } = await import("pdf-lib")
    const font = await document.embedFont(StandardFonts.Helvetica)
    const page = document.addPage([300, 400])
    page.drawText("<script>alert(1)</script> & <b>bold</b>", { x: 24, y: 340, size: 10, font })
    const bytes = await document.save()
    const file = new File([Uint8Array.from(bytes)], "markup.pdf", { type: "application/pdf" })
    const result = await run([file])
    expect(result.primaryText).not.toContain("<script>")
    expect(result.primaryText).not.toContain("<b>")
    expect(result.primaryText).toContain("&lt;script&gt;")
    expect(result.primaryText).toContain("&amp;")
  })
})
