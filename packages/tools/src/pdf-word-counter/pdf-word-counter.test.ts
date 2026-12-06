import { describe, expect, it } from "vitest"
import { decodeValues, type ValuesOf } from "@liteutils/toolkit"
import { PDFDocument, StandardFonts } from "pdf-lib"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { context, textFile } from "../_shared/fileFixtures.ts"

type CounterValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<CounterValues> = {}): CounterValues => {
  const decoded = decodeValues(meta.fields, overrides)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const run = async (files: ReadonlyArray<File>, overrides: Partial<CounterValues> = {}) =>
  definition.run({ files, values: values(overrides), presetSlug: "pdf-word-counter" }, context())

const textPdf = async (): Promise<File> => {
  const document = await PDFDocument.create()
  const font = await document.embedFont(StandardFonts.Helvetica)
  const first = document.addPage([300, 200])
  first.drawText("Hello world. A second sentence.", { x: 20, y: 150, size: 12, font })
  const second = document.addPage([300, 200])
  second.drawText("Another page with five words here.", { x: 20, y: 150, size: 12, font })
  const bytes = await document.save()
  return new File([Uint8Array.from(bytes)], "report.pdf", { type: "application/pdf" })
}

describe("pdf-word-counter", () => {
  it("declares a PDF text job with its own slug", () => {
    expect(meta.kind).toBe("job")
    expect(definition.runsIn).toBe("main")
    expect(meta.accepts).toEqual({
      tokens: ["pdf"],
      mimes: ["application/pdf"],
      extensions: [".pdf"],
      multiple: false,
      min: 1,
      max: 1,
    })
    expect(meta.produces).toEqual({ type: "text", format: "text" })
    expect(meta.primaryAction).toBe("Count words")
    expect(meta.presets[0]?.slug).toBe("pdf-word-counter")
  })

  it("requires a PDF", async () => {
    await expect(run([])).rejects.toThrow(/Stage a PDF/u)
    await expect(run([textFile("notes.txt", "hello")])).rejects.toThrow(/not a PDF/u)
  })

  it("counts the text layer and prints per-page rows", async () => {
    const result = await run([await textPdf()])
    expect(result.primaryText).toContain("PDF Word Counter · report.pdf")
    expect(result.primaryText).toContain("Pages: 2")
    expect(result.primaryText).toContain("Words: 11")
    expect(result.primaryText).toContain("Page 1: 5 words · 2 sentences")
    expect(result.primaryText).toContain("Page 2: 6 words · 1 sentence")
  })
})
