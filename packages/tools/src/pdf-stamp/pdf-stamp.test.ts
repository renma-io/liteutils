import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { batesLabel, formatStampDate, localIsoDate, parseStampDate, templateText } from "./stamp.ts"
import { context, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type StampValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<StampValues> = {}): StampValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = (file: File, overrides: Partial<StampValues> = {}) =>
  definition.run({ files: [file], values: values(overrides), presetSlug: "pdf-stamp" }, context())

const runFiles = (files: ReadonlyArray<File>, overrides: Partial<StampValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-stamp" }, context())

const pdfText = async (bytes: Uint8Array): Promise<string> => {
  const task = getDocument({
    data: Uint8Array.from(bytes),
    useSystemFonts: true,
    disableFontFace: true,
  })
  try {
    const document = await task.promise
    let text = ""
    for (let index = 1; index <= document.numPages; index += 1) {
      const page = await document.getPage(index)
      const content = await page.getTextContent()
      text += `${content.items.flatMap((item) => ("str" in item ? [item.str] : [])).join(" ")} `
    }
    return text
  } finally {
    await task.destroy()
  }
}

const outputOf = async (result: Awaited<ReturnType<typeof run>>): Promise<Uint8Array> => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return new Uint8Array(await block.data.arrayBuffer())
}

describe("pdf-stamp", () => {
  it("covers the three inventory rows with locked modes", () => {
    expect(meta.id).toBe("pdf-stamp")
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "pdf-add-date",
      "pdf-bates",
      "pdf-header-footer",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Add Date to PDF",
      "Bates Numbering",
      "PDF Header & Footer",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual([
      "date",
      "bates",
      "header-footer",
    ])
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
  })

  it("formats dates and template placeholders", () => {
    const date = new Date(2026, 11, 8)
    expect(localIsoDate(date)).toBe("2026-12-08")
    expect(formatStampDate(date, "iso")).toBe("2026-12-08")
    expect(formatStampDate(date, "long")).toBe("December 8, 2026")
    expect(formatStampDate(date, "short")).toBe("12/08/26")
    expect(parseStampDate("2026-12-08", new Date(2020, 0, 1))).toEqual(date)
    expect(parseStampDate("2026-02-30", date)).toBeUndefined()
    expect(parseStampDate("today", date)).toBe(date)
    expect(batesLabel("BATES-", 1, 6, 0)).toBe("BATES-000001")
    expect(batesLabel("BATES-", 999, 2, 1)).toBe("BATES-1000")
    expect(
      templateText("Page {page} of {pages} · {title} · {date}", {
        page: 2,
        pages: 9,
        title: "Report",
        date: "2026-12-08",
      }),
    ).toBe("Page 2 of 9 · Report · 2026-12-08")
  })

  it("stamps a fixed date on every page", async () => {
    const result = await run(await makePdf("sample.pdf", 3), {
      mode: "date",
      date: "2026-12-08",
      dateFormat: "iso",
      position: "bottom-right",
    })
    const text = await pdfText(await outputOf(result))
    expect(text.match(/2026-12-08/gu) ?? []).toHaveLength(3)
    const block = result.blocks[0]
    if (block?.kind !== "file") throw new Error("missing file")
    expect(block.name).toBe("stamped.pdf")
    expect(result.primaryText).toContain("Stamped 3 pages from sample.pdf")
  })

  it("numbers pages sequentially with a prefix and padding", async () => {
    const result = await run(await makePdf("case.pdf", 3), {
      mode: "bates",
      prefix: "CASE-",
      start: 7,
      digits: 4,
      position: "top-left",
    })
    const text = await pdfText(await outputOf(result))
    expect(text).toContain("CASE-0007")
    expect(text).toContain("CASE-0008")
    expect(text).toContain("CASE-0009")
    expect(result.primaryText).toContain("CASE-0007")
    expect(result.primaryText).toContain("CASE-0009")
  })

  it("draws a running header and footer with page placeholders", async () => {
    const result = await run(await makePdf("report.pdf", 3), {
      mode: "header-footer",
      header: "Confidential",
      footer: "Page {page} of {pages}",
    })
    const text = await pdfText(await outputOf(result))
    expect(text).toContain("Confidential")
    expect(text).toContain("Page 1 of 3")
    expect(text).toContain("Page 3 of 3")
    expect(result.primaryText).toContain("at header and footer")
  })

  it("returns notices for missing, wrong and empty inputs", async () => {
    const missing = await runFiles([])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF to stamp.",
    })
    const notPdf = await runFiles([textFile()])
    expect(notPdf.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const emptyHeader = await run(await makePdf("report.pdf", 1), {
      mode: "header-footer",
      header: " ",
      footer: " ",
    })
    expect(emptyHeader.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Add a header or footer line, or both.",
    })
    const badDate = await run(await makePdf("report.pdf", 1), {
      mode: "date",
      date: "2026-02-30",
    })
    expect(badDate.blocks[0]).toMatchObject({
      kind: "notice",
      body: "Enter the date as YYYY-MM-DD, or leave it as today.",
    })
  })

  it("keeps the copy original and inside the catalog rules", () => {
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
  })
})
