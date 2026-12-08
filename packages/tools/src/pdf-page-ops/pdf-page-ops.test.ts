import { describe, expect, it } from "vitest"
import { decodeValues, type Result, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"

type PageValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<PageValues> = {}): PageValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<PageValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: meta.presets[0].slug }, context())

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

const rotations = async (result: Result): Promise<ReadonlyArray<number>> => {
  const block = fileBlockOf(result)
  const document = await PDFDocument.load(new Uint8Array(await block.data.arrayBuffer()))
  return document.getPages().map((page) => page.getRotation().angle)
}

describe("pdf-page-ops", () => {
  it("declares three presets and a worker PDF output", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Apply")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["pdf-rotate", "Rotate Pages", "pdf"],
      ["pdf-reverse", "Reverse Pages", "pdf"],
      ["pdf-duplicate", "Duplicate Pages", "pdf"],
    ])
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { mode: "rotate" },
      { mode: "reverse" },
      { mode: "duplicate" },
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })

  it("rotates selected pages and adds to an existing rotation", async () => {
    const source = await makePdf("scan.pdf", 3)
    const result = await run([source], { mode: "rotate", angle: "90", pages: "1, 3" })
    expect(await rotations(result)).toEqual([90, 0, 90])
    expect(result.primaryText).toContain("Rotated pages 1, 3 by 90° in scan.pdf (3 pages).")
    const block = fileBlockOf(result)
    expect(block.name).toBe("scan-rotated.pdf")
    expect(isPdfBytes(new Uint8Array(await block.data.arrayBuffer()))).toBe(true)
  })

  it("normalises a rotation that passes 360 degrees", async () => {
    const source = await makePdf("scan.pdf", 1)
    const first = await run([source], { mode: "rotate", angle: "270", pages: "1" })
    const block = fileBlockOf(first)
    const rotated = new File([block.data], block.name, { type: block.mime })
    const twice = await run([rotated], { mode: "rotate", angle: "180", pages: "1" })
    expect(await rotations(twice)).toEqual([90])
  })

  it("reverses every page and keeps the text order", async () => {
    const result = await run([await makePdf("report.pdf", 3)], { mode: "reverse" })
    const texts = await pageTexts(result)
    expect(texts).toHaveLength(3)
    expect(texts[0]).toContain("page 3")
    expect(texts[1]).toContain("page 2")
    expect(texts[2]).toContain("page 1")
    expect(result.primaryText).toContain(
      "Reversed report.pdf (3 pages); the last page is now first.",
    )
  })

  it("duplicates selected pages beside the original", async () => {
    const result = await run([await makePdf("form.pdf", 3)], {
      mode: "duplicate",
      pages: "2",
      copies: 3,
      placement: "after",
    })
    const texts = await pageTexts(result)
    expect(texts).toHaveLength(5)
    expect(texts[0]).toContain("page 1")
    expect(texts[1]).toContain("page 2")
    expect(texts[2]).toContain("page 2")
    expect(texts[3]).toContain("page 2")
    expect(texts[4]).toContain("page 3")
    expect(result.primaryText).toContain("with 3 copies each, beside the original")
  })

  it("duplicates selected pages at the end", async () => {
    const result = await run([await makePdf("form.pdf", 2)], {
      mode: "duplicate",
      pages: "1",
      copies: 2,
      placement: "end",
    })
    const texts = await pageTexts(result)
    expect(texts.map((text) => text.match(/page \d/u)?.[0])).toEqual(["page 1", "page 2", "page 1"])
    expect(result.primaryText).toContain("at the end")
  })

  it("uses a requested output name and suffix fallbacks", async () => {
    const requested = await run([await makePdf("report.pdf", 2)], {
      mode: "reverse",
      outputName: "backwards",
    })
    expect(fileBlockOf(requested).name).toBe("backwards.pdf")
    const fallback = await run([await makePdf("report.pdf", 2)], { mode: "duplicate" })
    expect(fileBlockOf(fallback).name).toBe("report-duplicated.pdf")
  })

  it("returns notices for missing files, bad types, bad ranges and an empty selection", async () => {
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const wrong = await run([textFile()])
    expect(wrong.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const outside = await run([await makePdf("report.pdf", 2)], { mode: "rotate", pages: "9" })
    expect(outside.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
    const empty = await run([await makePdf("report.pdf", 2)], {
      mode: "duplicate",
      pages: " ",
    })
    expect(empty.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })
  })
})
