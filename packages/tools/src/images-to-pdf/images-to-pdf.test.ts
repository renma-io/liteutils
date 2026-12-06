import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  context,
  isPdfBytes,
  makeJpeg,
  makePng,
  makePdf,
  textFile,
} from "../_shared/pdfFixtures.ts"

type ImagesValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<ImagesValues> = {}): ImagesValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<ImagesValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "images-to-pdf" }, context())

const fileBlockOf = (result: Awaited<ReturnType<typeof run>>) => {
  const block = result.blocks[0]
  if (block?.kind !== "file") throw new Error("the first block is not a file")
  return block
}

const loaded = async (result: Awaited<ReturnType<typeof run>>) => {
  const block = fileBlockOf(result)
  const bytes = new Uint8Array(await block.data.arrayBuffer())
  return { block, bytes, document: await PDFDocument.load(bytes) }
}

describe("images-to-pdf", () => {
  it("declares a main-thread job for every legacy image type", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["image", "svg"],
      mimes: ["image/*"],
      extensions: [".png", ".jpg", ".jpeg", ".webp", ".avif", ".gif", ".bmp", ".svg"],
      multiple: true,
      min: 1,
    })
    expect(meta.produces).toEqual({ type: "files", tokens: ["pdf"], arity: "one" })
    expect(meta.fields.pageSize).toMatchObject({ default: "a4" })
    expect(meta.fields.orientation).toMatchObject({ default: "auto" })
    expect(meta.fields.fit).toMatchObject({ default: "contain" })
    expect(meta.fields.margin).toMatchObject({ default: 24, min: 0, max: 120 })
    expect(meta.sample).toBe("image")
    expect(meta.primaryAction).toBe("Combine")
    expect(meta.presets[0]?.slug).toBe("images-to-pdf")
    expect(meta.presets[0]?.name).toBe("Images to PDF")
  })

  it("combines PNG and JPEG bytes into A4 pages without re-encoding", async () => {
    const result = await run([makePng("receipt-1.png"), makeJpeg("receipt-2.jpg")])
    const { block, bytes, document } = await loaded(result)

    expect(block.name).toBe("images.pdf")
    expect(isPdfBytes(bytes)).toBe(true)
    expect(document.getPageCount()).toBe(2)
    expect(document.getPage(0).getSize()).toEqual({ width: 595.28, height: 841.89 })
    expect(result.primaryText).toContain("Combined 2 images into images.pdf.")
    expect(result.primaryText).toContain("2 pages · A4 auto orientation · contain fit ·")
    expect(result.primaryText).toContain("Images stay in the order they were staged.")
  })

  it("honours explicit orientation, fit page sizing and a zero margin", async () => {
    const result = await run([makePng()], {
      pageSize: "fit",
      orientation: "landscape",
      margin: 0,
      outputName: "receipt",
    })
    const { block, document } = await loaded(result)

    expect(block.name).toBe("receipt.pdf")
    expect(document.getPageCount()).toBe(1)
    expect(document.getPage(0).getSize()).toEqual({ width: 1, height: 1 })
    expect(result.primaryText).toContain("1 page · fit to each image · contain fit ·")

    const letter = await run([makePng()], { pageSize: "letter", orientation: "landscape" })
    expect((await loaded(letter)).document.getPage(0).getSize()).toEqual({
      width: 792,
      height: 612,
    })
  })

  it("uses the frozen suffix naming when the output name is blank", async () => {
    const one = await run([makePng("photo.png")], { outputName: "   " })
    expect(fileBlockOf(one).name).toBe("photo.pdf")

    const many = await run([makePng("photo.png"), makeJpeg("photo-2.jpg")], {
      outputName: "",
    })
    expect(fileBlockOf(many).name).toBe("photo-images.pdf")
  })

  it("returns a notice for missing, non-image and corrupt image input", async () => {
    const missing = await run([])
    expect(missing.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not combine these images",
      body: "Stage at least one image.",
    })

    const notImage = await run([await makePdf("document.pdf", 1)])
    expect(notImage.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "document.pdf is not an image this tool can read. Choose a PNG, JPEG, WebP, GIF, BMP, or SVG.",
    })

    const text = await run([textFile()])
    expect(text.blocks[0]).toMatchObject({ kind: "notice", tone: "error" })

    const corrupt = await run([new File(["not a png"], "broken.png", { type: "image/png" })])
    expect(corrupt.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Could not combine these images",
    })
    expect(String((corrupt.blocks[0] as { body?: string }).body)).toContain(
      "broken.png could not be read as an image.",
    )
  })

  it("maps the legacy page size, orientation, fit, margin, colour and name", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("images-to-pdf must map legacy options")
    expect(
      legacy(
        {
          pageSize: "a4",
          orientation: "auto",
          fit: "contain",
          margin: "24",
          background: "#FFFFFF",
          outputName: "images.pdf",
        },
        "images-to-pdf",
      ),
    ).toEqual({
      pageSize: "a4",
      orientation: "auto",
      fit: "contain",
      margin: 24,
      background: "#FFFFFF",
      outputName: "images.pdf",
    })
    expect(
      legacy(
        {
          pageSize: "letter",
          orientation: "landscape",
          fit: "cover",
          margin: "999",
          background: "1F3A68",
          outputName: "album.pdf",
        },
        "images-to-pdf",
      ),
    ).toEqual({
      pageSize: "letter",
      orientation: "landscape",
      fit: "cover",
      margin: 120,
      background: "#1F3A68",
      outputName: "album.pdf",
    })
    expect(legacy({ pageSize: "poster", margin: "-4" }, "images-to-pdf")).toMatchObject({
      pageSize: "a4",
      orientation: "auto",
      fit: "contain",
      margin: 0,
      background: "#FFFFFF",
      outputName: "images.pdf",
    })
  })
})
