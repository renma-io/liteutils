import { describe, expect, it } from "vitest"
import { decodeValues, type Result, type ValuesOf } from "@liteutils/toolkit"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { signPageNumber } from "./sign.ts"
import { closePdf, extractPageText, openPdf } from "../_shared/pdfRender.ts"
import { context, isPdfBytes, makePdf, textFile } from "../_shared/pdfFixtures.ts"

type SignValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<SignValues> = {}): SignValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<SignValues> = {}) => {
  const batch = definition.batch
  if (batch === undefined) throw new Error("pdf-sign must have a batch")
  return batch.run({ files, values: values(overrides), presetSlug: "pdf-sign" }, context())
}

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

describe("pdf-sign", () => {
  it("declares the frozen fields, copy and a worker batch", () => {
    expect(meta.kind).toBe("workspace")
    expect(meta.id).toBe("pdf-sign")
    expect(definition.batch?.runsIn).toBe("worker")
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
    expect(meta.presets[0]).toMatchObject({
      slug: "pdf-sign",
      name: "Sign PDF",
      description: "Draw or type a signature and place it on any page.",
    })
    expect(meta.fields.signature).toMatchObject({ default: "Ada Lovelace" })
    expect(meta.fields.page).toMatchObject({ default: 2, min: -999, max: 999 })
    expect(meta.fields.position).toMatchObject({ type: "choice", default: "bottom-right" })
    expect(meta.fields.size).toMatchObject({ default: 28, min: 8, max: 72 })
    expect(meta.fields.style).toMatchObject({ type: "choice", default: "italic" })
    expect(meta.fields.line).toMatchObject({ type: "toggle", default: true })
    expect(meta.fields.includeDate).toMatchObject({ type: "toggle", default: false })
    expect(meta.fields.color).toMatchObject({ type: "color", default: "#1F3A68" })
    expect(meta.fields.outputName).toMatchObject({ default: "signed.pdf" })
  })

  it("resolves positive, negative and out-of-range pages", () => {
    expect(signPageNumber(2, 3)).toBe(2)
    expect(signPageNumber(-1, 3)).toBe(3)
    expect(signPageNumber(-2, 3)).toBe(2)
    expect(() => signPageNumber(0, 3)).toThrow("Page 0 is outside this 3-page PDF.")
    expect(() => signPageNumber(4, 3)).toThrow("Page 4 is outside this 3-page PDF.")
    expect(() => signPageNumber(-4, 3)).toThrow("Page -4 is outside this 3-page PDF.")
  })

  it("signs the requested page with a selectable signature text", async () => {
    const source = await makePdf("contract.pdf", 3)
    const result = await run([source])
    const block = fileBlockOf(result)
    expect(block.name).toBe("signed.pdf")
    expect(result.primaryText).toContain("Signed page 2 of 3 at bottom right with “Ada Lovelace”.")
    expect(result.primaryText).toContain(
      "This is a visual signature, not a cryptographic certificate signature.",
    )
    expect(result.primaryText).toContain("Saved signed.pdf")
    expect(isPdfBytes(new Uint8Array(await block.data.arrayBuffer()))).toBe(true)

    const texts = await pageTexts(result)
    expect(texts).toHaveLength(3)
    expect(texts[0]).not.toContain("Ada Lovelace")
    expect(texts[1]).toContain("Ada Lovelace")
    expect(texts[2]).not.toContain("Ada Lovelace")
  })

  it("keeps -1 on the last page and uses a custom position and name", async () => {
    const source = await makePdf("contract.pdf", 3)
    const result = await run([source], {
      signature: "  Grace   Hopper ",
      page: -1,
      position: "top-left",
      outputName: "final",
    })
    expect(fileBlockOf(result).name).toBe("final.pdf")
    expect(result.primaryText).toContain("Signed page 3 of 3 at top left with “Grace Hopper”.")
    expect((await pageTexts(result))[2]).toContain("Grace Hopper")
  })

  it("returns a clear error for an empty signature and a page outside the document", async () => {
    const source = await makePdf("contract.pdf", 2)
    await expect(run([source], { signature: "   " })).rejects.toThrow("Type a signature first.")
    await expect(run([source], { page: 7 })).rejects.toThrow("Page 7 is outside this 2-page PDF.")
    await expect(run([textFile()])).rejects.toThrow("is not a PDF")
    await expect(run([])).rejects.toThrow("Stage a PDF to sign.")
  })

  it("maps every legacy option, including string booleans and colours", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("pdf-sign must map legacy options")
    expect(
      legacy(
        {
          signature: "Ada Lovelace",
          page: "4",
          position: "top-left",
          size: "32",
          style: "print",
          line: "false",
          includeDate: "true",
          color: "#abc",
          outputName: "contract-signed.pdf",
        },
        "pdf-sign",
      ),
    ).toEqual({
      signature: "Ada Lovelace",
      page: 4,
      position: "top-left",
      size: 32,
      style: "print",
      line: false,
      includeDate: true,
      color: "#AABBCC",
      outputName: "contract-signed.pdf",
    })
    expect(
      legacy(
        { page: "2.9", position: "middle", size: "200", style: "cursive", color: "blue" },
        "pdf-sign",
      ),
    ).toEqual({
      signature: "Ada Lovelace",
      page: 2,
      position: "bottom-right",
      size: 72,
      style: "italic",
      line: true,
      includeDate: false,
      color: "#1F3A68",
      outputName: "signed.pdf",
    })
  })
})
