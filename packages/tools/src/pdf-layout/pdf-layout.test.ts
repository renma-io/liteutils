import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument, StandardFonts } from "pdf-lib"
import definition from "./index.ts"
import { bookletOrder, mmToPt, nupBoxes, nupGrid, placementFor, visualSize } from "./layout.ts"
import { meta } from "./meta.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type LayoutValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<LayoutValues> = {}): LayoutValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<LayoutValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-booklet" }, context())

const fileOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

const load = async (result: Awaited<ReturnType<typeof run>>) => {
  const block = fileOf(result)
  const bytes = new Uint8Array(await block.data.arrayBuffer())
  expect(isPdfBytes(bytes)).toBe(true)
  return PDFDocument.load(bytes)
}

const makeSizedPdf = async (
  name: string,
  sizes: ReadonlyArray<readonly [number, number]>,
): Promise<File> => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  for (const [width, height] of sizes) {
    const page = document.addPage([width, height])
    page.drawText("page", { x: 8, y: Math.max(8, height - 18), size: 10, font })
  }
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], name, { type: "application/pdf" })
}

describe("pdf-layout", () => {
  it("declares one worker job with the exact six inventory presets", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("worker")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: true,
      min: 1,
      max: 2,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.sample).toBe("pdf")
    expect(meta.primaryAction).toBe("Arrange")
    const rows = meta.presets.map((preset) => ({
      slug: preset.slug,
      name: preset.name,
      category: preset.category,
      alsoIn: preset.alsoIn,
      locked: preset.locked,
    }))
    expect(rows).toEqual([
      {
        slug: "pdf-booklet",
        name: "PDF Booklet Maker",
        category: "pdf",
        alsoIn: [],
        locked: { mode: "booklet" },
      },
      {
        slug: "pdf-crop",
        name: "Crop PDF",
        category: "pdf",
        alsoIn: [],
        locked: { mode: "crop" },
      },
      {
        slug: "pdf-interleave",
        name: "Merge Front & Back Scans",
        category: "pdf",
        alsoIn: [],
        locked: { mode: "alternate" },
      },
      {
        slug: "pdf-margins",
        name: "Add Margins to PDF",
        category: "pdf",
        alsoIn: [],
        locked: { mode: "margins" },
      },
      {
        slug: "pdf-n-up",
        name: "N-up PDF (Pages per Sheet)",
        category: "pdf",
        alsoIn: [],
        locked: { mode: "nup" },
      },
      {
        slug: "pdf-resize",
        name: "Resize PDF Pages",
        category: "pdf",
        alsoIn: [],
        locked: { mode: "resize" },
      },
    ])
  })

  it("orders saddle-stitch sheets and pads to a four-page fold", () => {
    expect(bookletOrder(1)).toEqual([null, 1, null, null])
    expect(bookletOrder(4)).toEqual([4, 1, 2, 3])
    expect(bookletOrder(8)).toEqual([8, 1, 2, 7, 6, 3, 4, 5])
    expect(bookletOrder(9)).toEqual([null, 1, 2, null, null, 3, 4, 9, 8, 5, 6, 7])
  })

  it("computes N-up grids, boxes and fitted placements", () => {
    expect(nupGrid(2, "landscape")).toEqual({ columns: 2, rows: 1 })
    expect(nupGrid(4, "portrait")).toEqual({ columns: 2, rows: 2 })
    expect(nupGrid(6, "portrait")).toEqual({ columns: 2, rows: 3 })
    expect(nupGrid(6, "landscape")).toEqual({ columns: 3, rows: 2 })
    expect(nupGrid(9, "landscape")).toEqual({ columns: 3, rows: 3 })

    expect(nupBoxes({ width: 200, height: 100 }, 2, 1, 10, 20)).toEqual([
      { x: 10, y: 10, width: 80, height: 80 },
      { x: 110, y: 10, width: 80, height: 80 },
    ])

    expect(
      placementFor(
        { width: 100, height: 200, rotation: 0 },
        {
          x: 0,
          y: 0,
          width: 200,
          height: 200,
        },
      ),
    ).toMatchObject({ x: 50, y: 0, xScale: 1, yScale: 1 })
    expect(
      placementFor(
        { width: 100, height: 200, rotation: 0 },
        { x: 0, y: 0, width: 200, height: 200 },
        "stretch",
      ),
    ).toMatchObject({ x: 0, y: 0, xScale: 2, yScale: 1 })
    expect(
      placementFor(
        { width: 100, height: 200, rotation: 90 },
        {
          x: 0,
          y: 0,
          width: 200,
          height: 200,
        },
      ),
    ).toMatchObject({ x: 200, y: 50, xScale: 1, yScale: 1, rotation: 90 })
    expect(visualSize({ width: 100, height: 200, rotation: 270 })).toEqual({
      width: 200,
      height: 100,
    })
  })

  it("imposes a booklet on landscape sheets and pads the last fold", async () => {
    const source = await makePdf("guide.pdf", 5)
    const result = await run([source])
    const block = fileOf(result)
    expect(block.name).toBe("guide-booklet.pdf")
    expect(result.primaryText).toContain("a 2-sheet booklet")
    expect(result.primaryText).toContain("3 blank pages were added")
    expect(result.primaryText).toContain("Print double-sided")

    const booklet = await load(result)
    expect(booklet.getPageCount()).toBe(4)
    for (const index of booklet.getPageIndices()) {
      expect(booklet.getPage(index).getSize().width).toBeCloseTo(841.89, 1)
      expect(booklet.getPage(index).getSize().height).toBeCloseTo(595.28, 1)
    }
  })

  it("honours a custom output name and rejects multiple files for one-file modes", async () => {
    const source = await makePdf("guide.pdf", 4)
    const custom = await run([source], { outputName: "print me" })
    expect(fileOf(custom).name).toBe("print me.pdf")

    const extra = await run([source, await makePdf("second.pdf", 1)], { mode: "booklet" })
    expect(extra.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "This operation takes one PDF. Remove the extra files and try again.",
    })

    const empty = await run([])
    expect(empty.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage a PDF first.",
    })
  })

  it("crops every page by the numeric millimetre box", async () => {
    const source = await makeSizedPdf("wide.pdf", [[300, 400]])
    const result = await run([source], { mode: "crop" })
    expect(fileOf(result).name).toBe("wide-cropped.pdf")
    expect(result.primaryText).toContain("5 mm top, 5 mm right, 5 mm bottom and 5 mm left")

    const cropped = await load(result)
    const page = cropped.getPage(0)
    expect(page.getSize().width).toBeCloseTo(300 - mmToPt(10), 1)
    expect(page.getSize().height).toBeCloseTo(400 - mmToPt(10), 1)
    expect(page.getMediaBox().x).toBeCloseTo(mmToPt(5), 1)
  })

  it("rejects a crop that removes the whole page", async () => {
    const source = await makePdf("small.pdf", 1)
    const result = await run([source], {
      mode: "crop",
      cropLeft: 200,
      cropRight: 100,
    })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not arrange this PDF",
      body: "The crop removes all of page 1. Use smaller values or keep the original.",
    })
  })

  it("adds an even margin around each page", async () => {
    const source = await makeSizedPdf("notes.pdf", [
      [300, 400],
      [500, 300],
    ])
    const result = await run([source], { mode: "margins" })
    expect(fileOf(result).name).toBe("notes-margins.pdf")
    expect(result.primaryText).toContain("Added 10 mm of white space around all 2 pages")

    const padded = await load(result)
    expect(padded.getPageCount()).toBe(2)
    expect(padded.getPage(0).getSize().width).toBeCloseTo(300 + mmToPt(20), 1)
    expect(padded.getPage(0).getSize().height).toBeCloseTo(400 + mmToPt(20), 1)
    expect(padded.getPage(1).getSize().width).toBeCloseTo(500 + mmToPt(20), 1)
    expect(padded.getPage(1).getSize().height).toBeCloseTo(300 + mmToPt(20), 1)
  })

  it("places pages on a 2-up landscape sheet and a 4-up portrait grid", async () => {
    const source = await makePdf("deck.pdf", 5)
    const two = await run([source], { mode: "nup" })
    expect(fileOf(two).name).toBe("deck-n-up.pdf")
    expect(two.primaryText).toContain("on 3 A4 landscape sheets")
    const twoUp = await load(two)
    expect(twoUp.getPageCount()).toBe(3)
    expect(twoUp.getPage(0).getSize().width).toBeCloseTo(841.89, 1)
    expect(twoUp.getPage(0).getSize().height).toBeCloseTo(595.28, 1)

    const four = await run([source], { mode: "nup", perSheet: "4" })
    expect(four.primaryText).toContain("on 2 A4 portrait sheets")
    const fourUp = await load(four)
    expect(fourUp.getPageCount()).toBe(2)
    expect(fourUp.getPage(0).getSize().width).toBeCloseTo(595.28, 1)
    expect(fourUp.getPage(0).getSize().height).toBeCloseTo(841.89, 1)
  })

  it("resizes every page to the chosen paper and fit", async () => {
    const source = await makeSizedPdf("mixed.pdf", [
      [300, 400],
      [500, 300],
    ])
    const result = await run([source], { mode: "resize" })
    expect(fileOf(result).name).toBe("mixed-resized.pdf")
    expect(result.primaryText).toContain("A4 portrait")
    expect(result.primaryText).toContain("fitted inside")
    const resized = await load(result)
    expect(resized.getPageCount()).toBe(2)
    for (const index of resized.getPageIndices()) {
      expect(resized.getPage(index).getSize().width).toBeCloseTo(595.28, 1)
      expect(resized.getPage(index).getSize().height).toBeCloseTo(841.89, 1)
    }

    const landscape = await run([source], {
      mode: "resize",
      orientation: "landscape",
      fit: "stretch",
      paper: "letter",
    })
    expect(landscape.primaryText).toContain("LETTER landscape")
    expect(landscape.primaryText).toContain("stretched")
    const stretched = await load(landscape)
    expect(stretched.getPage(0).getSize().width).toBeCloseTo(792, 1)
    expect(stretched.getPage(0).getSize().height).toBeCloseTo(612, 1)
  })

  it("interleaves fronts and backs, reversing the second scan by default", async () => {
    const fronts = await makeSizedPdf("fronts.pdf", [
      [100, 100],
      [200, 200],
    ])
    const backs = await makeSizedPdf("backs.pdf", [
      [300, 300],
      [400, 400],
    ])
    const result = await run([fronts, backs], { mode: "alternate" })
    expect(fileOf(result).name).toBe("fronts-interleaved.pdf")
    expect(result.primaryText).toContain("The second scan was read in reverse order")

    const paired = await load(result)
    expect(paired.getPageCount()).toBe(4)
    expect(paired.getPageIndices().map((index) => paired.getPage(index).getSize().width)).toEqual([
      100, 400, 200, 300,
    ])
  })

  it("keeps the second scan's order when asked", async () => {
    const fronts = await makeSizedPdf("fronts.pdf", [[100, 100]])
    const backs = await makeSizedPdf("backs.pdf", [
      [300, 300],
      [400, 400],
    ])
    const result = await run([fronts, backs], { mode: "alternate", backOrder: "keep" })
    const paired = await load(result)
    expect(paired.getPageIndices().map((index) => paired.getPage(index).getSize().width)).toEqual([
      100, 300, 400,
    ])
  })

  it("requires exactly two scans for interleave and rejects non-PDF input", async () => {
    const front = await makePdf("front.pdf", 1)
    const back = await makePdf("back.pdf", 1)
    const one = await run([front], { mode: "alternate" })
    expect(one.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Stage two PDFs: the front scan first and the back scan second.",
    })
    const three = await run([front, back, await makePdf("extra.pdf", 1)], {
      mode: "alternate",
    })
    expect(three.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Interleave exactly two PDFs: the front scan and the back scan.",
    })

    const notPdf = await run([textFile()], { mode: "resize" })
    expect(notPdf.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "notes.txt is not a PDF. Stage a PDF file and try again.",
    })
  })
})
