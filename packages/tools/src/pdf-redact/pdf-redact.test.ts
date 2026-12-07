import { describe, expect, it } from "vitest"
import { decodeValues } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { analyzeRedaction, redactReceipt } from "./redact.ts"
import { PDFDocument } from "pdf-lib"
import { context, makePdf, textFile } from "../_shared/pdfFixtures.ts"

const values = (overrides: Record<string, unknown> = {}) => {
  const decoded = decodeValues(meta.fields, {
    search: "Account number",
    matchCase: false,
    wholeWord: false,
    pages: "all",
    dpi: 150,
    padding: 2,
    outputName: "redacted.pdf",
    ...overrides,
  })
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Record<string, unknown> = {}) => {
  const batch = definition.batch
  if (batch === undefined) throw new Error("pdf-redact must have a batch")
  return batch.run({ files, values: values(overrides), presetSlug: "pdf-redact" }, context())
}

const blankPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([300, 400])
  return new File([Uint8Array.from(await document.save())], "blank.pdf", {
    type: "application/pdf",
  })
}

describe("pdf-redact", () => {
  it("declares the frozen fields, copy and a main-thread batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.icon).toBe("eye-off")
    expect(meta.sample).toBe("pdf")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.presets[0]).toMatchObject({
      slug: "pdf-redact",
      name: "Redact PDF (secure)",
      description: "Permanently remove text instead of drawing a box over it.",
    })
    expect(meta.fields.search).toMatchObject({ default: "Account number" })
    expect(meta.fields.matchCase).toMatchObject({ type: "toggle", default: false })
    expect(meta.fields.wholeWord).toMatchObject({ type: "toggle", default: false })
    expect(meta.fields.pages).toMatchObject({ default: "all" })
    expect(meta.fields.dpi).toMatchObject({ default: 150, min: 72, max: 400 })
    expect(meta.fields.padding).toMatchObject({ default: 2, min: 0, max: 24, step: 0.5 })
    expect(meta.fields.outputName).toMatchObject({ default: "redacted.pdf" })
    expect(definition.batch).toMatchObject({ runsIn: "main" })
  })

  it("keeps the frozen receipt wording", () => {
    const file = new File(["x"], "invoice.pdf", { type: "application/pdf" })
    expect(redactReceipt(file, "Account number", 2, [1], 3, "redacted.pdf", "2.2 KB")).toBe(
      [
        "Redacted 2 matches for “Account number” on page 1 of invoice.pdf.",
        "Flattened 1 page so the hidden text is gone; 2 pages kept their selectable text.",
        "Saved redacted.pdf (2.2 KB).",
      ].join("\n"),
    )
    expect(redactReceipt(file, "Total", 1, [1, 3], 3, "clean.pdf", "1 KB")).toContain(
      "Redacted 1 match for “Total” on pages 1, 3 of invoice.pdf.",
    )
  })

  it("finds matches without rendering while keeping the page count", async () => {
    const source = await makePdf("invoice.pdf", 3)
    const analysis = await analyzeRedaction(source, {
      search: "Liteutils",
      matchCase: false,
      wholeWord: false,
      pages: "all",
      padding: 2,
      maxPreviewPages: 0,
    })
    expect(analysis.pageCount).toBe(3)
    expect(analysis.matchCount).toBe(3)
    expect(analysis.matchedPages).toEqual([1, 2, 3])
    expect(analysis.textPages).toBe(3)

    const none = await analyzeRedaction(source, {
      search: "Account number",
      matchCase: false,
      wholeWord: false,
      pages: "all",
      padding: 2,
    })
    expect(none.matchCount).toBe(0)
    expect(none.matchedPages).toEqual([])
    expect(none.previewUrl).toBeNull()
  })

  it("rejects empty searches, missing files and files outside the selected pages", async () => {
    const source = await makePdf("invoice.pdf", 2)
    await expect(run([source], { search: "   " })).rejects.toThrow("Type the text to redact.")
    await expect(run([])).rejects.toThrow("Stage a PDF to redact.")
    await expect(run([textFile()])).rejects.toThrow("is not a PDF")
    await expect(run([source], { pages: "7" })).rejects.toThrow("outside")
  })

  it("explains when there is no text layer and when nothing matches", async () => {
    await expect(run([await blankPdf()])).rejects.toThrow(
      "This PDF has no text layer to search. Redaction needs selectable text; image-only scans need OCR first.",
    )
    await expect(run([await makePdf("invoice.pdf", 1)])).rejects.toThrow(
      "No matches for “Account number” on the selected pages. Check the spelling or turn off whole-word matching.",
    )
  })

  it("maps legacy options and decodes the saved recipe values", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-redact must map legacy options")
    expect(
      legacy(
        {
          search: " Account number ",
          matchCase: "true",
          wholeWord: "yes",
          pages: "1-3",
          dpi: "500",
          padding: "-2",
          outputName: "clean.pdf",
        },
        "pdf-redact",
      ),
    ).toEqual({
      search: " Account number ",
      matchCase: true,
      wholeWord: false,
      pages: "1-3",
      dpi: 400,
      padding: 0,
      outputName: "clean.pdf",
    })

    const saved = decodeValues(meta.fields, {
      search: "Account number",
      matchCase: "false",
      wholeWord: "false",
      pages: "all",
      dpi: "150",
      padding: "2",
      outputName: "redacted.pdf",
    })
    expect(saved.issues).toEqual([])
    expect(saved.values).toEqual({
      search: "Account number",
      matchCase: false,
      wholeWord: false,
      pages: "all",
      dpi: 150,
      padding: 2,
      outputName: "redacted.pdf",
    })
  })
})
