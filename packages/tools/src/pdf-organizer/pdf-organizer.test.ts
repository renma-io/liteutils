import { describe, expect, it } from "vitest"
import { decodeValues, type Result, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { parsePageOrder } from "./organize.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type OrganizerValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<OrganizerValues> = {}): OrganizerValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<OrganizerValues> = {}) => {
  const batch = definition.batch
  if (batch === undefined) throw new Error("the workspace has no batch run")
  return batch.run(
    {
      files,
      values: values(overrides),
      presetSlug: "pdf-organizer",
    },
    context(),
  )
}

const fileBlockOf = (result: Result) => {
  const block = result.blocks.find((candidate) => candidate.kind === "file")
  if (block?.kind !== "file") throw new Error("the first block is not a file")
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

describe("pdf-organizer definition", () => {
  it("declares the legacy fields, copy and a worker batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.id).toBe("pdf-organizer")
    expect(definition.batch?.runsIn).toBe("worker")
    expect(meta.fields.order).toMatchObject({ type: "text", default: "1, 3, 2" })
    expect(meta.fields.outputName).toMatchObject({ type: "text", default: "organized.pdf" })
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.sample).toBe("pdf")
    expect(Object.hasOwn(meta, "chain")).toBe(false)
    expect(meta.presets[0]?.slug).toBe("pdf-organizer")
    expect(meta.presets[0]?.name).toBe("Page Organizer")
    expect(meta.presets[0]?.description).toBe(
      "Drag pages into a new order, delete extras, and export.",
    )
    expect(Object.hasOwn(meta.presets[0] ?? {}, "legacySlugs")).toBe(false)
    expect(meta.presets[0]?.defaults).toEqual({
      order: "1, 3, 2",
      outputName: "organized.pdf",
    })
    expect(meta.presets[0]?.copy.faq[0]).toEqual({
      q: "Can I undo a reorder?",
      a: "Yes, until you export.",
    })
    expect(meta.presets[0]?.copy.howTo).toHaveLength(3)
    expect(meta.presets.map((preset) => [preset.slug, preset.name])).toEqual([
      ["pdf-organizer", "Page Organizer"],
      ["pdf-reorder", "Reorder Pages"],
    ])
    expect(meta.presets[1]).toMatchObject({
      defaults: { order: "2, 1", outputName: "reordered.pdf" },
    })
    expect(meta.presets[1]?.description.length).toBeGreaterThanOrEqual(20)
    expect(meta.presets[1]?.description.length).toBeLessThanOrEqual(120)
    expect(meta.presets[1]?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(meta.presets[1]?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(meta.presets[1]?.copy.howTo).toHaveLength(3)
  })

  it("maps the frozen option ids through legacyOptions", () => {
    expect(
      meta.legacyOptions?.(
        { order: "2, 1", outputName: "reordered.pdf", unknown: "ignored" },
        "pdf-organizer",
      ),
    ).toEqual({ order: "2, 1", outputName: "reordered.pdf" })
    expect(meta.legacyOptions?.({}, "pdf-organizer")).toEqual({
      order: "1, 3, 2",
      outputName: "organized.pdf",
    })
  })
})

describe("pdf-organizer page order", () => {
  it("parses numbers, ranges, odd and even into zero-based indexes", () => {
    expect(parsePageOrder("1, 3-4", 5)).toEqual([0, 2, 3])
    expect(parsePageOrder("odd", 5)).toEqual([0, 2, 4])
    expect(parsePageOrder("even", 5)).toEqual([1, 3])
    expect(parsePageOrder("all", 3)).toEqual([0, 1, 2])
    expect(parsePageOrder("2, 2", 3)).toEqual([1, 1])
  })

  it("rejects an empty order and a page outside the document", () => {
    expect(() => parsePageOrder(" ", 3)).toThrow(/pages to keep/u)
    expect(() => parsePageOrder("4", 3)).toThrow(/outside this 3-page PDF/u)
  })
})

describe("pdf-organizer batch export", () => {
  it("reorders, deletes and names the exported PDF", async () => {
    const source = await makePdf("report.pdf", 4)
    const result = await run([source], { order: "2, 1, 4", outputName: "tidy" })
    const block = fileBlockOf(result)

    expect(block.name).toBe("tidy.pdf")
    expect(block.mime).toBe("application/pdf")
    expect(isPdfBytes(new Uint8Array(await block.data.arrayBuffer()))).toBe(true)
    expect(result.primaryText).toContain("Reordered 4 pages into 3 pages: 2, 1, 4.")
    expect(result.primaryText).toContain("Removed pages: 3.")
    expect(result.primaryText).toContain("Saved tidy.pdf")

    const texts = await pageTexts(result)
    expect(texts).toHaveLength(3)
    expect(texts[0]).toContain("page 2")
    expect(texts[1]).toContain("page 1")
    expect(texts[2]).toContain("page 4")

    const document = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
    expect(document.getPageCount()).toBe(3)
  })

  it("keeps the legacy duplicate-page note", async () => {
    const result = await run([await makePdf("report.pdf", 3)], { order: "1, 1" })
    expect(result.primaryText).toContain("Some pages appear more than once.")
    const texts = await pageTexts(result)
    expect(texts).toHaveLength(2)
    expect(texts[0]).toContain("page 1")
    expect(texts[1]).toContain("page 1")
  })

  it("requires a PDF and at least one kept page", async () => {
    await expect(run([])).rejects.toThrow(/Stage a PDF/u)
    await expect(run([textFile("notes.txt", "not a pdf")])).rejects.toThrow(/not a PDF/u)
    await expect(run([await makePdf("report.pdf", 3)], { order: " " })).rejects.toThrow(
      /pages to keep/u,
    )
  })
})
