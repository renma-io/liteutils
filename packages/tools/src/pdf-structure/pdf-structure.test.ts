import { describe, expect, it } from "vitest"
import { decodeValues, type Block, type ValuesOf } from "@liteutils/toolkit"
import {
  PDFDocument,
  PDFName,
  PDFString,
  StandardFonts,
  cmyk,
  degrees,
  rgb,
  setFillingCmykColor,
  setStrokingRgbColor,
} from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context } from "../_shared/fileFixtures.ts"
import { makeJpeg, makePng, textFile } from "../_shared/pdfFixtures.ts"

type StructureValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<StructureValues> = {}): StructureValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (
  files: ReadonlyArray<File>,
  overrides: Partial<StructureValues> = {},
): Promise<Awaited<ReturnType<typeof definition.run>>> =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-structure" }, context())

const pdfFile = (bytes: Uint8Array, name = "document.pdf"): File =>
  new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })

const blocksOf = (result: Awaited<ReturnType<typeof run>>, kind: Block["kind"]): ReadonlyArray<Block> =>
  result.blocks.filter((block) => block.kind === kind)

const richPdf = async (name = "report.pdf"): Promise<File> => {
  const document = await PDFDocument.create()
  document.setTitle("Quarterly report")
  document.setAuthor("Ada Lovelace")
  document.setSubject("Structure fixture")
  document.setKeywords(["pdf", "structure", "liteutils"])
  document.setCreator("Liteutils tests")
  document.setProducer("pdf-lib")
  document.setLanguage("en-GB")
  document.setCreationDate(new Date("2026-02-03T04:05:06Z"))
  document.setModificationDate(new Date("2026-02-04T05:06:07Z"))
  const helvetica = await document.embedFont(StandardFonts.Helvetica)
  const times = await document.embedFont(StandardFonts.TimesRoman)

  const first = document.addPage([612, 792])
  first.drawText("Quarterly report", {
    x: 72,
    y: 700,
    size: 22,
    font: helvetica,
    color: rgb(0.13, 0.11, 0.09),
  })
  first.drawText("Prepared for the desk.", {
    x: 72,
    y: 660,
    size: 12,
    font: times,
    color: cmyk(0, 0.2, 0.9, 0.1),
  })
  first.pushOperators(
    setFillingCmykColor(0.1, 0.2, 0.3, 0.4),
    setStrokingRgbColor(0.9, 0.1, 0.2),
  )

  const second = document.addPage([595.28, 841.89])
  second.setRotation(degrees(90))
  second.drawText("Appendix", {
    x: 72,
    y: 700,
    size: 18,
    font: helvetica,
    color: rgb(0.2, 0.4, 0.6),
  })

  const png = await document.embedPng(await makePng("chart.png").arrayBuffer())
  const jpeg = await document.embedJpg(await makeJpeg("photo.jpg").arrayBuffer())
  first.drawImage(png, { x: 72, y: 500, width: 40, height: 40 })
  second.drawImage(jpeg, { x: 72, y: 500, width: 40, height: 40 })

  const form = document.getForm()
  const field = form.createTextField("name")
  field.setText("Ada")
  field.addToPage(first, { x: 72, y: 100, width: 180, height: 22 })

  await document.attach(new TextEncoder().encode("Attached note\n"), "notes/readme.txt", {
    mimeType: "text/plain",
    description: "A note from the fixture",
  })

  const catalog = document.catalog
  catalog.set(PDFName.of("MarkInfo"), document.context.obj({ Marked: true }))
  const outline = document.context.obj({ Title: PDFString.of("Introduction") })
  outline.set(
    PDFName.of("First"),
    document.context.obj({ Title: PDFString.of("Opening section") }),
  )
  catalog.set(PDFName.of("Outlines"), outline)
  const xmp = [
    '<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>',
    '<x:xmpmeta xmlns:x="adobe:ns:meta/">',
    '<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">',
    '<rdf:Description xmlns:pdfaid="http://www.aiim.org/pdfa/ns/id/" pdfaid:part="2" pdfaid:conformance="B"/>',
    "</rdf:RDF>",
    "</x:xmpmeta>",
    '<?xpacket end="w"?>',
  ].join("")
  catalog.set(
    PDFName.of("Metadata"),
    document.context.register(
      document.context.stream(xmp, { Type: "Metadata", Subtype: "XML" }),
    ),
  )

  return pdfFile(await document.save(), name)
}

const versionPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([200, 200])
  document.catalog.set(PDFName.of("Version"), PDFName.of("2.0"))
  return pdfFile(await document.save(), "version.pdf")
}

const emptyPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  return pdfFile(await document.save({ addDefaultPage: false }), "empty.pdf")
}

const unknownBoxPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  const page = document.addPage([200, 200])
  page.node.set(PDFName.of("MediaBox"), document.context.obj([0, 0, 0, 0]))
  return pdfFile(await document.save(), "unknown-box.pdf")
}

const badFontPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  const page = document.addPage([200, 200])
  const resources = page.node.Resources()
  if (resources === undefined) throw new Error("fixture page has no resources")
  resources.set(
    PDFName.of("Font"),
    document.context.obj({
      Empty: document.context.obj({}),
      Bad: 1,
    }),
  )
  return pdfFile(await document.save(), "bad-fonts.pdf")
}

const embeddedFontPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  const page = document.addPage([200, 200])
  const fontStream = document.context.register(
    document.context.flateStream(new Uint8Array([1, 2, 3, 4]), { Length: 4 }),
  )
  const descriptor = document.context.register(
    document.context.obj({
      Type: "FontDescriptor",
      FontName: PDFName.of("EmbeddedFixture"),
      Flags: 4,
      FontFile2: fontStream,
    }),
  )
  const embedded = document.context.register(
    document.context.obj({
      Type: "Font",
      Subtype: "TrueType",
      BaseFont: PDFName.of("EmbeddedFixture"),
      Encoding: PDFName.of("WinAnsiEncoding"),
      FontDescriptor: descriptor,
    }),
  )
  page.node.setFontDictionary(PDFName.of("F7"), embedded)
  const cid = document.context.register(
    document.context.obj({
      Type: "Font",
      Subtype: "CIDFontType2",
      BaseFont: PDFName.of("CIDFixture"),
      FontDescriptor: descriptor,
    }),
  )
  const type0 = document.context.register(
    document.context.obj({
      Type: "Font",
      Subtype: "Type0",
      BaseFont: PDFName.of("CIDFixture"),
      Encoding: PDFName.of("Identity-H"),
      DescendantFonts: [cid],
      ToUnicode: fontStream,
    }),
  )
  page.node.setFontDictionary(PDFName.of("F8"), type0)
  return pdfFile(await document.save(), "embedded-fonts.pdf")
}

const blankPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([200, 200])
  return pdfFile(await document.save(), "blank.pdf")
}

const encryptedPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  document.addPage([200, 200])
  document.context.trailerInfo.Encrypt = document.context.obj({
    Filter: "Standard",
    V: 1,
    R: 2,
    O: "owner",
    U: "user",
    P: -4,
  })
  return pdfFile(await document.save(), "locked.pdf")
}

describe("pdf-structure", () => {
  it("declares one worker job with six focused presets", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.icon).toBe("layers")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.primaryAction).toBe("Inspect")
    expect(meta.sample).toBe("pdf")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "pdf-color-space",
      "pdf-fonts",
      "pdf-page-counter",
      "pdf-page-dimensions",
      "pdf-structure",
      "pdf-version",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "PDF Color Space Inspector",
      "PDF Font Inspector",
      "PDF Page Counter",
      "PDF Page Size & Orientation",
      "PDF Structure Inspector",
      "PDF Version Checker",
    ])
    expect(meta.presets.map((preset) => preset.category)).toEqual([
      "pdf",
      "pdf",
      "pdf",
      "pdf",
      "pdf",
      "pdf",
    ])
    expect(meta.presets.map((preset) => preset.alsoIn)).toEqual([
      [],
      [],
      [],
      [],
      [],
      [],
    ])
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { view: "colors" },
      { view: "fonts" },
      { view: "overview" },
      { view: "pages" },
      { view: "structure" },
      { view: "version" },
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.howTo?.length).toBeGreaterThanOrEqual(2)
      expect(preset.copy.howTo?.length).toBeLessThanOrEqual(5)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("counts pages and summarises versions, sizes and rotation", async () => {
    const result = await run([await richPdf()], { view: "overview" })
    const metric = result.blocks[0]
    expect(metric).toMatchObject({ kind: "metric", label: "Pages", value: "2" })
    expect(result.primaryText).toContain("PDF Page Counter · report.pdf")
    expect(result.primaryText).toContain("Pages: 2")
    expect(result.primaryText).toContain("PDF version: 1.7")
    expect(result.primaryText).toContain("Letter portrait (1)")
    expect(result.primaryText).toContain("A4 landscape (1)")
    expect(result.blocks.at(-1)).toMatchObject({ kind: "json" })
  })

  it("reports every page's size, orientation, rotation and paper name", async () => {
    const result = await run([await richPdf()], { view: "pages" })
    expect(result.primaryText).toContain("Page 1: 612 × 792 pt")
    expect(result.primaryText).toContain("8.50 × 11.00 in")
    expect(result.primaryText).toContain("portrait · 0° · Letter")
    expect(result.primaryText).toContain("Page 2: 595.28 × 841.89 pt")
    expect(result.primaryText).toContain("landscape · 90° · A4")
    const table = blocksOf(result, "table")[0]
    expect(table).toMatchObject({ kind: "table" })
    if (table?.kind === "table") {
      expect(table.rows).toHaveLength(2)
      expect(table.rows[0]?.[5]).toBe("Letter")
    }
  })

  it("reports standard fonts, encodings, pages and Unicode maps", async () => {
    const result = await run([await richPdf()], { view: "fonts" })
    expect(result.primaryText).toContain("PDF Font Inspector · report.pdf")
    expect(result.primaryText).toContain("Fonts: 2")
    expect(result.primaryText).toContain("Helvetica")
    expect(result.primaryText).toContain("Times-Roman")
    expect(result.primaryText).toContain("Type1")
    expect(result.primaryText).toContain("not embedded")
    expect(result.primaryText).toContain("pages 1-2")
    const table = blocksOf(result, "table")[0]
    if (table?.kind === "table") {
      expect(table.rows).toHaveLength(2)
      expect(table.rows[0]?.slice(1, 5)).toEqual(["Type1", "WinAnsiEncoding", "No", "No"])
    }
  })

  it("reports embedded TrueType and Type0 fonts", async () => {
    const result = await run([await embeddedFontPdf()], { view: "fonts" })
    expect(result.primaryText).toContain("EmbeddedFixture")
    expect(result.primaryText).toContain("CIDFixture")
    expect(result.primaryText).toContain("TrueType")
    expect(result.primaryText).toContain("Type0")
    expect(result.primaryText).toContain("embedded")
    expect(result.primaryText).toContain("Identity-H")
    expect(result.primaryText).toContain("Unicode maps: 1")
  })

  it("lists image color spaces and content color operators", async () => {
    const result = await run([await richPdf()], { view: "colors" })
    expect(result.primaryText).toContain("PDF Color Space Inspector · report.pdf")
    expect(result.primaryText).toContain("Images: 2")
    expect(result.primaryText).toContain("DeviceRGB")
    expect(result.primaryText).toContain("DeviceCMYK")
    expect(result.primaryText).toContain("fill")
    expect(result.primaryText).toContain("stroke")
    const tables = blocksOf(result, "table")
    expect(tables.length).toBe(2)
    if (tables[0]?.kind === "table") {
      expect(tables[0].rows.some((row) => row[3] === "DeviceRGB")).toBe(true)
    }
    if (tables[1]?.kind === "table") {
      expect(tables[1].rows.some((row) => row[0] === "DeviceCMYK")).toBe(true)
    }
  })

  it("summarises metadata, attachments, forms, outlines, tagging and PDF/A", async () => {
    const result = await run([await richPdf()], { view: "structure" })
    expect(result.primaryText).toContain("PDF Structure Inspector · report.pdf")
    expect(result.primaryText).toContain("Title: Quarterly report")
    expect(result.primaryText).toContain("Author: Ada Lovelace")
    expect(result.primaryText).toContain("Fonts: 2 · Images: 2 · Attachments: 1")
    expect(result.primaryText).toContain("Tagged: yes · Outlines: 1 · Form fields: 1")
    expect(result.primaryText).toContain("Output intent: PDF/A-2b")
    expect(result.primaryText).toContain("Attachments: 1")
    const tables = blocksOf(result, "table")
    expect(tables.some((table) => table.kind === "table" && table.rows.some((row) => row[0] === "notes/readme.txt"))).toBe(true)
  })

  it("compares the header and catalog version and flags an override", async () => {
    const result = await run([await versionPdf()], { view: "version" })
    expect(result.primaryText).toContain("PDF Version Checker · version.pdf")
    expect(result.primaryText).toContain("Header: 1.7")
    expect(result.primaryText).toContain("Catalog override: 2.0")
    expect(result.primaryText).toContain("Effective version: 2.0")
    expect(result.primaryText).toContain("Linearized: No")
    expect(result.blocks.some((block) => block.kind === "notice" && block.title === "Catalog version override")).toBe(true)
  })

  it("handles a zero-page PDF without throwing", async () => {
    const result = await run([await emptyPdf()], { view: "overview" })
    expect(result.primaryText).toContain("Pages: 0")
    expect(result.blocks[0]).toMatchObject({ kind: "metric", label: "Pages", value: "0" })
    expect(result.blocks.some((block) => block.kind === "notice" && block.title === "No pages")).toBe(true)
  })

  it("reports unknown page dimensions as a notice", async () => {
    const result = await run([await unknownBoxPdf()], { view: "pages" })
    expect(result.primaryText).toContain("Page 1: unknown size")
    expect(result.blocks.some((block) => block.kind === "notice" && block.title === "Some page sizes are unknown")).toBe(true)
  })

  it("handles incomplete and malformed font dictionaries", async () => {
    const result = await run([await badFontPdf()], { view: "fonts" })
    expect(result.primaryText).toContain("Fonts: 2")
    expect(result.primaryText).toContain("Unknown")
    expect(result.blocks.some((block) => block.kind === "notice" && block.title === "Some font entries are incomplete")).toBe(true)
  })

  it("handles a PDF with no font resources", async () => {
    const result = await run([await blankPdf()], { view: "fonts" })
    expect(result.primaryText).toContain("No font resources were declared")
    expect(result.blocks.some((block) => block.kind === "notice" && block.title === "No font resources")).toBe(true)
  })

  it("returns an error notice for a non-PDF", async () => {
    const result = await run([textFile()], { view: "overview" })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not inspect this PDF",
      body: "notes.txt is not a PDF. Stage a PDF file and try again.",
    })
  })

  it("returns an error notice for an encrypted PDF", async () => {
    const result = await run([await encryptedPdf()], { view: "overview" })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not inspect this PDF",
    })
    if (result.blocks[0]?.kind === "notice") {
      expect(result.blocks[0].body).toContain("password-protected")
    }
  })

  it("returns an error notice when no file is staged", async () => {
    const result = await run([])
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF to inspect.",
    })
  })
})
