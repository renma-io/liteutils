import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { parseDocx, parsePptx, readOfficeDocument } from "./ooxml.ts"
import { zipBytes } from "../_shared/zip.ts"
import { context } from "../_shared/pdfFixtures.ts"

type OfficeValues = ValuesOf<typeof meta.fields>

const encoder = new TextEncoder()

const docxXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Quarterly Report</w:t></w:r></w:p>
    <w:p><w:r><w:t>Ada &amp; Bob</w:t></w:r><w:r><w:t xml:space="preserve"> wrote this.</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="0"/></w:numPr></w:pPr><w:r><w:t>First point</w:t></w:r></w:p>
    <w:p><w:pPr><w:numPr><w:ilvl w:val="1"/></w:numPr></w:pPr><w:r><w:t>Nested point</w:t></w:r></w:p>
    <w:p><w:r><w:br w:type="page"/></w:r><w:r><w:t>After the break</w:t></w:r></w:p>
  </w:body>
</w:document>`

const slideXml = (title: string, body: string[]): string => `<?xml version="1.0" encoding="UTF-8"?>
<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>${title}</a:t></a:r></a:p>${body
    .map((line) => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`)
    .join("")}</p:txBody></p:sp></p:spTree></p:cSld>
</p:sld>`

const zip = async (
  name: string,
  entries: ReadonlyArray<readonly [string, string]>,
  mime: string,
): Promise<File> => {
  const bytes = await zipBytes(
    entries.map(([entryName, text]) => ({ name: entryName, bytes: encoder.encode(text) })),
  )
  return new File([Uint8Array.from(bytes)], name, { type: mime })
}

const docxFile = (name = "report.docx"): Promise<File> =>
  zip(
    name,
    [
      [
        "[Content_Types].xml",
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
      ],
      ["word/document.xml", docxXml],
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  )

const pptxFile = (name = "deck.pptx"): Promise<File> =>
  zip(
    name,
    [
      ["ppt/slides/slide10.xml", slideXml("Closing", ["Thanks for reading."])],
      ["ppt/slides/slide1.xml", slideXml("Opening", ["A local deck."])],
      [
        "ppt/slides/slide2.xml",
        slideXml("Agenda", ["First item", "Second item with an &amp; sign"]),
      ],
    ],
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  )

const valuesFor = (presetIndex: number): OfficeValues => {
  const preset = meta.presets[presetIndex]
  if (preset === undefined) throw new Error("missing preset")
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  const extras = preset as { readonly defaults?: Partial<OfficeValues> }
  Object.assign(raw, extras.defaults)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = (file: File, presetSlug: string, presetIndex = 0) =>
  definition.run({ files: [file], values: valuesFor(presetIndex), presetSlug }, context())

const outputBytes = async (result: Awaited<ReturnType<typeof run>>): Promise<Uint8Array> => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return new Uint8Array(await block.data.arrayBuffer())
}

describe("office-to-pdf parsing", () => {
  it("reads Word headings, paragraphs, lists and page breaks in order", () => {
    const document = parseDocx(docxXml, "report.docx")
    expect(document.kind).toBe("docx")
    expect(document.words).toBe(13)
    expect(document.blocks).toEqual([
      { kind: "heading", level: 1, text: "Quarterly Report" },
      { kind: "paragraph", level: 0, text: "Ada & Bob wrote this." },
      { kind: "list", level: 0, text: "First point" },
      { kind: "list", level: 1, text: "Nested point" },
      { kind: "page-break", level: 0, text: "" },
      { kind: "paragraph", level: 0, text: "After the break" },
    ])
  })

  it("orders PowerPoint slides by their numeric part name", () => {
    const parts = {
      "ppt/slides/slide10.xml": encoder.encode(slideXml("Closing", ["Thanks."])),
      "ppt/slides/slide1.xml": encoder.encode(slideXml("Opening", ["A local deck."])),
      "ppt/slides/slide2.xml": encoder.encode(slideXml("Agenda", ["First", "Second"])),
    }
    const document = parsePptx(parts, "deck.pptx")
    expect(document.slides).toBe(3)
    const headings = document.blocks.filter((block) => block.kind === "heading")
    expect(headings.map((block) => block.text)).toEqual(["Opening", "Agenda", "Closing"])
    expect(document.blocks.filter((block) => block.kind === "page-break")).toHaveLength(2)
  })

  it("detects the two modern Office extensions and rejects the old formats", async () => {
    expect((await readOfficeDocument(await docxFile())).kind).toBe("docx")
    expect((await readOfficeDocument(await pptxFile())).kind).toBe("pptx")
    const old = new File(["legacy"], "letter.doc", { type: "application/msword" })
    await expect(readOfficeDocument(old)).rejects.toThrow(
      "not a Word (.docx) or PowerPoint (.pptx)",
    )
  })
})

describe("office-to-pdf job", () => {
  it("covers both inventory rows with exact names and categories", () => {
    expect(meta.id).toBe("office-to-pdf")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.primaryAction).toBe("Convert")
    expect(meta.accepts).toMatchObject({
      tokens: ["docx", "pptx"],
      multiple: false,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["docx-to-pdf", "Word to PDF", "pdf"],
      ["pptx-to-pdf", "PowerPoint to PDF", "pdf"],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.faq.some((entry) => /not|no\./iu.test(entry.a))).toBe(true)
    }
  })

  it("converts a Word file for every preset and writes a readable PDF", async () => {
    for (const [index, preset] of meta.presets.entries()) {
      const result = await run(await docxFile(), preset.slug, index)
      expect(result.blocks[0]?.kind).toBe("file")
      expect(result.primaryText).toContain("Converted report.docx")
      const bytes = await outputBytes(result)
      expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-")
      const document = await PDFDocument.load(bytes, { updateMetadata: false })
      expect(document.getPageCount()).toBeGreaterThanOrEqual(1)
    }
  })

  it("writes one PDF page per slide and preserves the order", async () => {
    const result = await run(await pptxFile(), "pptx-to-pdf", 1)
    const bytes = await outputBytes(result)
    const document = await PDFDocument.load(bytes, { updateMetadata: false })
    expect(document.getPageCount()).toBe(3)
    const text = result.primaryText ?? ""
    expect(text).toContain("3 slides")
    expect(text).toContain("3 PDF pages")
    const stats = result.blocks.find((block) => block.kind === "stats")
    expect(stats?.kind).toBe("stats")
  })

  it("returns notices for a missing file, a text file and an empty package", async () => {
    await expect(
      definition.run({ files: [], values: valuesFor(0), presetSlug: "docx-to-pdf" }, context()),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
    await expect(
      run(new File(["hello"], "notes.txt", { type: "text/plain" }), "docx-to-pdf"),
    ).resolves.toMatchObject({ blocks: [{ kind: "notice" }] })
    const empty = await zip(
      "empty.docx",
      [],
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    )
    await expect(run(empty, "docx-to-pdf")).resolves.toMatchObject({
      blocks: [{ kind: "notice" }],
    })
  })

  it("reports the staged type in the inspection facts", async () => {
    const facts = await definition.inspect?.(await pptxFile())
    expect(facts).toContainEqual({ label: "Type", value: "PowerPoint .pptx" })
  })
})
