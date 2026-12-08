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
  definition.run({ files, values: values(overrides), presetSlug: "pdf-to-text" }, context())

const blankPdf = async (name = "blank.pdf"): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([300, 400])
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })
}

describe("pdf-to-text", () => {
  it("declares a main-thread text job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.primaryAction).toBe("Extract text")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([["pdf-to-text", "PDF to Text", "pdf", ["text"]]])
    expect(meta.presets[0]?.description.length).toBeGreaterThanOrEqual(20)
    expect(meta.presets[0]?.description.length).toBeLessThanOrEqual(120)
    expect(meta.presets[0]?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(meta.presets[0]?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(meta.presets[0]?.copy.howTo).toHaveLength(3)
  })

  it("extracts every page with a blank line between pages", async () => {
    const result = await run([await makePdf("report.pdf", 3)])
    expect(result.primaryText).toContain("Liteutils page 1")
    expect(result.primaryText).toContain("Liteutils page 2")
    expect(result.primaryText).toContain("Liteutils page 3")
    expect(result.primaryText).toContain("\n\n")
    expect(result.blocks[0]).toMatchObject({
      kind: "code",
      language: "text",
      fileName: "document.txt",
    })
    expect(result.blocks.some((block) => block.kind === "stats")).toBe(true)
  })

  it("honours a page subset and each separator", async () => {
    const source = await makePdf("report.pdf", 3)
    const labels = await run([source], { pages: "2-3", separator: "page-label" })
    expect(labels.primaryText).toContain("--- Page 2 ---")
    expect(labels.primaryText).toContain("--- Page 3 ---")
    expect(labels.primaryText).not.toContain("--- Page 1 ---")

    const feed = await run([source], { separator: "form-feed", trim: false })
    expect((feed.primaryText ?? "").split("\f")).toHaveLength(3)

    const none = await run([source], { separator: "none" })
    expect(none.primaryText).not.toContain("\f")
  })

  it("reports pages without a text layer instead of inventing words", async () => {
    const result = await run([await blankPdf()])
    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]).toMatchObject({ kind: "notice", tone: "warn" })
    expect(result.primaryText).toBe("")
  })

  it("returns notices for a bad range, a non-PDF and a missing file", async () => {
    const outside = await run([await makePdf("report.pdf", 2)], { pages: "8" })
    expect(outside.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const wrong = await run([textFile()])
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("uses the requested download name", async () => {
    const result = await run([await makePdf("report.pdf", 1)], { outputName: "notes" })
    expect(result.blocks[0]).toMatchObject({ kind: "code", fileName: "notes.txt" })
  })
})
