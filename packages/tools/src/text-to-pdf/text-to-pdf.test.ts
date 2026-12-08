import { describe, expect, it } from "vitest"
import { decodeValues, type FileBlock, type MetricBlock, type ValuesOf } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs"
import definition, { pdfFileName } from "./index.ts"
import { meta } from "./meta.ts"
import {
  decodeEntities,
  documentText,
  estimatedPages,
  htmlToMarkdownLines,
  parseDocument,
} from "./text.ts"
import { toPdfText } from "./pdf.ts"

type TextToPdfValues = ValuesOf<typeof meta.fields>

const values = (overrides: Partial<TextToPdfValues> = {}): TextToPdfValues => {
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const presetValues = (slug: string, overrides: Partial<TextToPdfValues> = {}): TextToPdfValues => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`missing preset ${slug}`)
  const raw: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(meta.fields)) raw[key] = field.default
  Object.assign(raw, preset.defaults, preset.locked, overrides)
  const decoded = decodeValues(meta.fields, raw)
  if (decoded.issues.length > 0) throw new Error(JSON.stringify(decoded.issues))
  return decoded.values
}

const metric = (result: ReturnType<typeof computeWith>): MetricBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block
}

const noticeTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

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

describe("text-to-pdf", () => {
  it("covers the three inventory rows with locked sources", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "html-to-pdf",
      "markdown-to-pdf",
      "text-to-pdf",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "HTML to PDF",
      "Markdown to PDF",
      "Text to PDF",
    ])
    expect(meta.presets.map((preset) => preset.locked?.source)).toEqual([
      "html",
      "markdown",
      "text",
    ])
    expect(meta.presets.map((preset) => preset.category)).toEqual(["pdf", "pdf", "pdf"])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    for (const result of results) {
      expect(metric(result).label).toBe("Document")
      expect(result.primaryText?.length ?? 0).toBeGreaterThan(0)
    }
    expect(results[0]?.primaryText).toContain("Local document")
    expect(results[1]?.primaryText).toContain("• First point")
    expect(results[2]?.primaryText).toContain("Liteutils turns plain text")
  })

  it("parses Markdown headings, lists and inline links", () => {
    const parsed = parseDocument(
      "markdown",
      "# Title\n\n## Section\n\n- one\n- two\n\n1. first\n\nA [link](https://example.com) and **bold** text.",
    )
    expect(parsed.lines.map((line) => [line.style, line.text])).toEqual([
      ["heading1", "Title"],
      ["body", ""],
      ["heading2", "Section"],
      ["body", ""],
      ["body", "• one"],
      ["body", "• two"],
      ["body", ""],
      ["body", "1. first"],
      ["body", ""],
      ["body", "A link (https://example.com) and bold text."],
    ])
    expect(parsed.words).toBeGreaterThan(5)
  })

  it("reduces HTML to visible blocks, decodes entities and drops scripts", () => {
    expect(decodeEntities("A &amp; B &lt;C&gt; &#39;quoted&#39;")).toBe("A & B <C> 'quoted'")
    const html =
      "<h1>Report</h1><script>alert(1)</script><p>One &amp; two.</p><ul><li>First</li></ul><style>p{color:red}</style>"
    expect(htmlToMarkdownLines(html)).toBe("# Report\n\nOne & two.\n\n- First")
    const parsed = parseDocument("html", html)
    expect(documentText(parsed)).toBe("Report\n\nOne & two.\n\n• First")
    expect(parsed.lines[0]).toEqual({ text: "Report", style: "heading1" })
  })

  it("estimates pages and maps unsupported characters", () => {
    const parsed = parseDocument("text", "word ".repeat(500))
    expect(estimatedPages(parsed, 40, 40)).toBeGreaterThan(1)
    expect(toPdfText("“quoted” — dash 🚀")).toEqual({
      text: '"quoted" - dash ?',
      replaced: 1,
    })
    expect(pdfFileName(" report ")).toBe("report.pdf")
    expect(pdfFileName("report.PDF")).toBe("report.PDF")
    expect(pdfFileName("../", "fallback.pdf")).toBe("..-.pdf")
  })

  it("returns a notice for empty input", () => {
    expect(noticeTitle(computeWith(definition, { source: "text", text: "   " }))).toBe(
      "Add something to convert.",
    )
    expect(
      noticeTitle(computeWith(definition, { source: "html", text: "<script>x</script>" })),
    ).toBe("Add something to convert.")
  })

  it("renders a real PDF with selectable text and page numbers", async () => {
    const action = definition.actions?.pdf
    if (action === undefined) throw new Error("text-to-pdf has no PDF action")
    const block = (await action.run(
      values({ text: "Hello PDF\n\nSecond paragraph.", pageNumbers: true }),
      { now: new Date(0), random: () => 0.5, presetSlug: "text-to-pdf", locale: "en-US" },
    )) as FileBlock
    expect(block.name).toBe("document.pdf")
    const bytes = new Uint8Array(await block.data.arrayBuffer())
    expect(String.fromCharCode(...bytes.subarray(0, 5))).toBe("%PDF-")
    const text = await pdfText(bytes)
    expect(text).toContain("Hello PDF")
    expect(text).toContain("Second paragraph.")
    expect(text).toContain("1 / 1")
  })

  it("maps the legacy option record with safe defaults", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("text-to-pdf has no legacyOptions")
    expect(legacy({}, "text-to-pdf")).toMatchObject({
      source: "text",
      text: "",
      title: "Local document",
      pageSize: "a4",
      fontSize: 11,
      margin: 48,
      pageNumbers: true,
      outputName: "document.pdf",
    })
    expect(
      legacy(
        {
          source: "markdown",
          text: "# Hi",
          pageSize: "letter",
          fontSize: "99",
          margin: "1",
          pageNumbers: "off",
          outputName: "notes",
        },
        "markdown-to-pdf",
      ),
    ).toMatchObject({
      source: "markdown",
      text: "# Hi",
      pageSize: "letter",
      fontSize: 24,
      margin: 12,
      pageNumbers: false,
      outputName: "notes",
    })
    expect(presetValues("markdown-to-pdf").source).toBe("markdown")
  })
})
