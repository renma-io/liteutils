import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument, PDFName, PDFRawStream, StandardFonts } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type CleanValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<CleanValues> = {}): CleanValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = (file: File, overrides: Partial<CleanValues> = {}) =>
  definition.run(
    { files: [file], values: values(overrides), presetSlug: "pdf-remove-metadata" },
    context(),
  )

const outputOf = async (result: Awaited<ReturnType<typeof run>>): Promise<Uint8Array> => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return new Uint8Array(await block.data.arrayBuffer())
}

const metadataPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.setTitle("Quarterly report")
  document.setAuthor("Ada Lovelace")
  document.setSubject("Local analysis")
  document.setKeywords(["finance", "quarterly"])
  document.setCreator("Liteutils test")
  document.setProducer("pdf-lib")
  const font = await document.embedFont(StandardFonts.Helvetica)
  const page = document.addPage([300, 400])
  page.drawText("Report page", { x: 32, y: 340, size: 16, font })
  const dict = document.context.obj({
    Type: PDFName.of("Metadata"),
    Subtype: PDFName.of("XML"),
  })
  const xmp = new TextEncoder().encode(
    '<?xpacket begin=""?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"></rdf:RDF></x:xmpmeta><?xpacket end="w"?>',
  )
  document.catalog.set(
    PDFName.of("Metadata"),
    document.context.register(PDFRawStream.of(dict, xmp)),
  )
  const bytes = await document.save()
  return new File([new Uint8Array(bytes)], "report.pdf", { type: "application/pdf" })
}

describe("pdf-remove-metadata", () => {
  it("covers the inventory row with a file-producing job", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.presets.map((preset) => preset.slug)).toEqual(["pdf-remove-metadata"])
    expect(meta.presets[0]?.name).toBe("Remove PDF Metadata")
    expect(meta.presets[0]?.category).toBe("pdf")
    expect(meta.presets[0]?.alsoIn).toEqual(["security"])
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Remove metadata")
    expect(meta.presets[0]?.description.length).toBeGreaterThanOrEqual(20)
    expect(meta.presets[0]?.description.length).toBeLessThanOrEqual(120)
    expect(meta.presets[0]?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(meta.presets[0]?.copy.faq.length).toBeGreaterThanOrEqual(1)
  })

  it("clears the document information and the XMP packet", async () => {
    const source = await metadataPdf()
    const result = await run(source)
    expect(result.primaryText).toBe(
      "Removed document metadata from report.pdf and saved no-metadata.pdf.",
    )
    const bytes = await outputOf(result)
    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    expect(document.getTitle() ?? "").toBe("")
    expect(document.getAuthor() ?? "").toBe("")
    expect(document.getSubject() ?? "").toBe("")
    expect(document.getKeywords() ?? "").toBe("")
    expect(document.getCreator() ?? "").toBe("")
    expect(document.getProducer() ?? "").toBe("")
    expect(document.catalog.lookup(PDFName.of("Metadata"))).toBeUndefined()
    const stats = result.blocks.find((block) => block.kind === "stats")
    if (stats?.kind !== "stats") throw new Error("missing stats")
    expect(stats.items).toContainEqual({ label: "XMP packet", value: "removed" })
  })

  it("can keep the XMP packet while clearing the Info dictionary", async () => {
    const result = await run(await metadataPdf(), { removeXmp: false })
    const document = await PDFDocument.load(await outputOf(result), { updateMetadata: false })
    expect(document.catalog.lookup(PDFName.of("Metadata"))).toBeDefined()
    const stats = result.blocks.find((block) => block.kind === "stats")
    if (stats?.kind !== "stats") throw new Error("missing stats")
    expect(stats.items).toContainEqual({ label: "XMP packet", value: "kept" })
  })

  it("handles a PDF with no metadata and writes a named copy", async () => {
    const result = await run(await makePdf("plain.pdf", 2), { outputName: "clean" })
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("missing file")
    expect(block.name).toBe("clean.pdf")
    const stats = result.blocks.find((candidate) => candidate.kind === "stats")
    if (stats?.kind !== "stats") throw new Error("missing stats")
    expect(stats.items).toContainEqual({ label: "XMP packet", value: "not present" })
  })

  it("rejects a missing file and a non-PDF", async () => {
    await expect(
      definition.run({ files: [], values: values(), presetSlug: "pdf-remove-metadata" }, context()),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
    await expect(run(textFile())).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
  })

  it("maps the legacy options with safe defaults", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-remove-metadata has no legacyOptions")
    expect(legacy({}, "pdf-remove-metadata")).toEqual({
      removeXmp: true,
      outputName: "no-metadata.pdf",
    })
    expect(legacy({ removeXmp: "false", outputName: "clean" }, "pdf-remove-metadata")).toEqual({
      removeXmp: false,
      outputName: "clean",
    })
  })
})
