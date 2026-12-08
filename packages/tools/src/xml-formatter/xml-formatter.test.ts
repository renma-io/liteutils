import { describe, expect, it } from "vitest"
import type {
  CodeBlock,
  MetricBlock,
  NoticeBlock,
  StatsBlock,
  TableBlock,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { formatXml, minifyXml, parseXml } from "./xml.ts"

const first = <T extends { readonly kind: string }>(
  blocks: ReadonlyArray<{ readonly kind: string }>,
  kind: T["kind"],
): T => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as T
}

const noticeOf = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block
}

describe("xml-formatter", () => {
  it("covers both inventory rows with the validator mode locked", () => {
    expect(meta.id).toBe("xml-formatter")
    expect(meta.output).toBe("xml")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["xml-formatter", "XML Formatter", "developer"],
      ["xml-validator", "XML Validator", "developer"],
    ])
    const formatterPreset: object = meta.presets[0] ?? {}
    expect("locked" in formatterPreset).toBe(false)
    expect(meta.presets[1]?.locked).toEqual({ mode: "validate" })
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const code = first<CodeBlock>(results[0]?.blocks ?? [], "code")
    expect(code.language).toBe("xml")
    expect(code.code).toContain('<catalog>\n  <book id="1">')
    expect(first<MetricBlock>(results[1]?.blocks ?? [], "metric")).toMatchObject({
      label: "Well-formed XML",
      tone: "good",
      value: "7 elements",
    })
  })

  it("formats nested elements and keeps mixed content inline", () => {
    const parsed = parseXml('<root><item a="1">x</item><item a="2"/></root>')
    expect(parsed.ok).toBe(true)
    if (parsed.document === undefined) throw new Error("missing document")
    expect(formatXml(parsed.document, { indent: "  ", keepComments: true })).toBe(
      '<root>\n  <item a="1">x</item>\n  <item a="2"/>\n</root>',
    )
    const mixed = parseXml("<p>Hello <b>world</b>!</p>")
    if (mixed.document === undefined) throw new Error("missing mixed document")
    expect(formatXml(mixed.document, { indent: "  ", keepComments: true })).toBe(
      "<p>Hello <b>world</b>!</p>",
    )
  })

  it("minifies whitespace-only text but keeps a space inside inline text", () => {
    const parsed = parseXml("<root><a>one</a> <b>two</b></root>")
    if (parsed.document === undefined) throw new Error("missing document")
    expect(minifyXml(parsed.document, true)).toBe("<root><a>one</a> <b>two</b></root>")
    const block = parseXml("<root>\n  <a>one</a>\n  <b/>\n</root>")
    if (block.document === undefined) throw new Error("missing block document")
    expect(minifyXml(block.document, true)).toBe("<root><a>one</a><b/></root>")
  })

  it("drops comments only when asked and keeps CDATA exact", () => {
    const parsed = parseXml("<root><!-- note --><![CDATA[a < b]]></root>")
    if (parsed.document === undefined) throw new Error("missing document")
    expect(formatXml(parsed.document, { indent: "  ", keepComments: true })).toBe(
      "<root><!-- note --><![CDATA[a < b]]></root>",
    )
    expect(formatXml(parsed.document, { indent: "  ", keepComments: false })).toBe(
      "<root><![CDATA[a < b]]></root>",
    )
    expect(minifyXml(parsed.document, false)).toBe("<root><![CDATA[a < b]]></root>")
  })

  it("reports mismatched tags with line and column", () => {
    const parsed = parseXml("<root>\n  <item></root>")
    expect(parsed.ok).toBe(false)
    expect(parsed.issues[0]).toMatchObject({ line: 2, column: 9 })
    expect(parsed.issues[0]?.message).toContain("Expected </item>")
    const result = computeWith(definition, { mode: "validate", text: "<root>\n  <item></root>" })
    expect(noticeOf(result).title).toBe("That XML is not well-formed.")
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows[0]?.[0]).toBe("2")
  })

  it("rejects duplicate attributes, bare ampersands and multiple roots", () => {
    expect(parseXml('<root a="1" a="2"/>').issues[0]?.message).toContain("appears twice")
    expect(parseXml("<root>Tom & Jerry</root>").issues[0]?.message).toContain("bare &")
    expect(parseXml("<a/><b/>").issues[0]?.message).toContain("only one root")
    expect(parseXml("<root><!-- open</root>").issues[0]?.message).toContain("closing -->")
    expect(parseXml('<root><?xml version="1.0"?></root>').issues[0]?.message).toContain(
      "must be the first construct",
    )
  })

  it("validates a well-formed document and counts its structure", () => {
    const result = computeWith(definition, {
      mode: "validate",
      text: '<root a="1"><item>one</item><item><!-- c -->two</item></root>',
    })
    expect(result.primaryText).toBe("Well-formed XML: 3 elements, maximum depth 2.")
    const stats = first<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "Attributes", value: "1" })
    expect(stats.items).toContainEqual({ label: "Comments", value: "1" })
  })

  it("formats and minifies through the compute contract", () => {
    const formatted = computeWith(definition, {
      mode: "format",
      text: "<root><a>1</a><b>2</b></root>",
    })
    expect(formatted.primaryText).toBe("<root>\n  <a>1</a>\n  <b>2</b>\n</root>")
    const minified = computeWith(definition, {
      mode: "minify",
      text: "<root>\n  <a>1</a>\n  <b>2</b>\n</root>",
    })
    expect(minified.primaryText).toBe("<root><a>1</a><b>2</b></root>")
  })

  it("returns notices for empty and invalid input", () => {
    expect(noticeOf(computeWith(definition, { mode: "format", text: "   " })).title).toBe(
      "Add XML to check.",
    )
    expect(noticeOf(computeWith(definition, { mode: "format", text: "<root>" })).title).toBe(
      "That XML is not well-formed.",
    )
  })
})
