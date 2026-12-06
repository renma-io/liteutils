import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makeFormPdf, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type FlattenValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<FlattenValues> = {}): FlattenValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<FlattenValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-flatten" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

const withTitle = async (file: File, title: string): Promise<File> => {
  const document = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()))
  document.setTitle(title)
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], file.name, { type: "application/pdf" })
}

describe("pdf-flatten", () => {
  it("declares a worker job with the legacy toggles", () => {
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
    expect(meta.fields.updateAppearances).toMatchObject({ type: "toggle", default: true })
    expect(meta.fields.removeMetadata).toMatchObject({ type: "toggle", default: false })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Flatten")
    expect(meta.presets[0]?.slug).toBe("pdf-flatten")
    expect(meta.presets[0]?.name).toBe("Flatten PDF Form")
  })

  it("exports a PDF with no form fields unchanged", async () => {
    const source = await makePdf("plain.pdf", 2)
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block.name).toBe("flat.pdf")
    expect(result.primaryText).toContain(
      "No interactive form fields were found, so the pages were exported unchanged.",
    )
    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(isPdfBytes(bytes)).toBe(true)
    const document = await PDFDocument.load(bytes)
    expect(document.getPageCount()).toBe(2)
  })

  it("flattens a filled form and reports the field types", async () => {
    const source = await makeFormPdf("application.pdf")
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block.name).toBe("flat.pdf")
    expect(result.primaryText).toContain(
      "Flattened 2 fields (1 text, 1 checkbox). The form is now read-only.",
    )
    const document = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
    expect(document.getPageCount()).toBe(1)
    expect(document.getForm().getFields()).toHaveLength(0)
  })

  it("clears document info when asked and honours a custom output name", async () => {
    const source = await withTitle(await makeFormPdf("application.pdf"), "Application")
    const result = await run([source], { removeMetadata: true, outputName: "locked" })
    const block = fileBlockOf(result)
    expect(block.name).toBe("locked.pdf")
    expect(result.primaryText).toContain("Document info was removed.")
    const document = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
    expect(document.getTitle() ?? "").toBe("")
  })

  it("returns a notice for missing and non-PDF input", async () => {
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a filled form to flatten.",
    })
    const notPdf = await run([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not flatten this PDF",
    })
  })

  it("maps the legacy toggles and output name", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-flatten must map legacy options")
    expect(
      legacy(
        { updateAppearances: "true", removeMetadata: "false", outputName: "flat.pdf" },
        "pdf-flatten",
      ),
    ).toEqual({ updateAppearances: true, removeMetadata: false, outputName: "flat.pdf" })
    expect(legacy({ updateAppearances: "false", removeMetadata: "on" }, "pdf-flatten")).toEqual({
      updateAppearances: false,
      removeMetadata: true,
      outputName: "flat.pdf",
    })
    expect(legacy({ updateAppearances: "maybe", removeMetadata: "0" }, "pdf-flatten")).toEqual({
      updateAppearances: true,
      removeMetadata: false,
      outputName: "flat.pdf",
    })
  })
})
