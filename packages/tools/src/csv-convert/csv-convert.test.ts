import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { detectDelimiter, formatCsv, parseCsv, validateRows } from "./csv.ts"

const codeOf = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks.find((candidate) => candidate.kind === "code")
  return block?.kind === "code" ? block.code : ""
}

const noticeOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  return block?.kind === "notice" ? block : undefined
}

describe("csv-convert", () => {
  it("declares the exact inventory presets, locks and empty cross-listings", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["csv-delimiter-converter", "CSV Delimiter Converter", "data"],
      ["csv-formatter", "CSV Formatter", "data"],
      ["csv-to-tsv", "CSV to TSV", "data"],
      ["csv-validator", "CSV Validator", "data"],
      ["tsv-to-csv", "TSV to CSV", "data"],
    ])
    expect(meta.presets.find((preset) => preset.slug === "csv-to-tsv")?.locked).toEqual({
      mode: "convert",
      from: "comma",
      to: "tab",
    })
    expect(meta.presets.find((preset) => preset.slug === "tsv-to-csv")?.locked).toEqual({
      mode: "convert",
      from: "tab",
      to: "comma",
    })
    expect(meta.presets.find((preset) => preset.slug === "csv-validator")?.locked).toEqual({
      mode: "validate",
    })
    for (const preset of meta.presets) {
      expect(preset.alsoIn).toEqual([])
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.output).toBe("csv")
    expect(meta.fields.to.visibleWhen).toEqual({ field: "mode", is: ["convert"] })
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(5)
    expect(codeOf(results[0] ?? { blocks: [] })).toContain("name,role,score")
    expect(codeOf(results[1] ?? { blocks: [] })).toContain("Ada Lovelace,Engineer,98")
    expect(codeOf(results[2] ?? { blocks: [] })).toBe(
      "name\trole\tscore\nAda Lovelace\tEngineer\t98\nGrace Hopper\tAdmiral\t95\nAlan Turing\tResearcher\t92",
    )
    expect(codeOf(results[4] ?? { blocks: [] })).toContain("name,role,score")
    expect(noticeOf(results[3] ?? { blocks: [] })?.tone).toBe("info")
  })

  it("detects comma, semicolon, tab and pipe outside quoted fields", () => {
    expect(detectDelimiter("a,b\n1,2")).toBe("comma")
    expect(detectDelimiter('"Lovelace, Ada";role\nAda;Engineer')).toBe("semicolon")
    expect(detectDelimiter("a\tb\n1\t2")).toBe("tab")
    expect(detectDelimiter("a|b\n1|2")).toBe("pipe")
    expect(detectDelimiter('"Lovelace, Ada",role')).toBe("comma")
    expect(detectDelimiter("single")).toBe("comma")
  })

  it("parses quoted cells and reports unclosed quotes as a notice", () => {
    const parsed = parseCsv('name,note\nAda,"said ""hello"""', "auto")
    expect(parsed.ok).toBe(true)
    if (parsed.ok) {
      expect(parsed.rows).toEqual([
        ["name", "note"],
        ["Ada", 'said "hello"'],
      ])
    }
    const result = computeWith(definition, { text: 'name,note\nAda,"hello' })
    expect(noticeOf(result)?.tone).toBe("error")
    expect(noticeOf(result)?.body).toContain("unclosed quoted field")
    expect(computeWith(definition, { text: "   " }).blocks[0]?.kind).toBe("notice")
  })

  it("writes minimal and all-field quoting with LF or CRLF endings", () => {
    const rows = [
      ["name", "note"],
      ["Ada", "a,b"],
      ["Grace", 'say "hi"'],
    ]
    expect(formatCsv(rows, "comma", "minimal", "lf")).toBe(
      'name,note\nAda,"a,b"\nGrace,"say ""hi"""',
    )
    expect(formatCsv(rows, "comma", "all", "crlf")).toBe(
      '"name","note"\r\n"Ada","a,b"\r\n"Grace","say ""hi"""',
    )
    expect(formatCsv(rows, "tab", "all", "lf")).toBe(
      '"name"\t"note"\n"Ada"\t"a,b"\n"Grace"\t"say ""hi"""',
    )
  })

  it("reports ragged rows, blank rows, duplicate headers and blank headers", () => {
    const report = validateRows([
      ["name", "name", "", "score"],
      ["Ada", "Lovelace", "x", "98"],
      ["Grace", "Hopper"],
      ["", "", "", ""],
    ])
    expect(report).toEqual({
      dataRows: 3,
      columns: 4,
      blankRows: [4],
      ragged: [{ row: 3, columns: 2 }],
      duplicateHeaders: ["name"],
      blankHeaders: [3],
    })
    const result = computeWith(definition, {
      text: "name,name,,score\nAda,Lovelace,x,98\nGrace,Hopper\n,,,",
      mode: "validate",
    })
    expect(noticeOf(result)?.tone).toBe("warn")
    expect(result.blocks.some((block) => block.kind === "table")).toBe(true)
    expect(result.primaryText).toContain("Duplicate column name")
  })

  it("keeps quoted newlines and repeated quotes through conversion", () => {
    const result = computeWith(definition, {
      text: 'name,note\nAda,"line one\nline two"\nGrace,"say ""hi"""',
      from: "auto",
      to: "pipe",
    })
    expect(codeOf(result)).toBe('name|note\nAda|"line one\nline two"\nGrace|"say ""hi"""')
    expect(noticeOf(result)).toBeUndefined()
  })

  it("honours the visible Validate preset and the convert-only fields", () => {
    const validator = computeWith(definition, { mode: "validate" })
    expect(noticeOf(validator)?.title).toBe("Valid CSV")
    expect(meta.fields.to.visibleWhen).toEqual({ field: "mode", is: ["convert"] })
    expect(meta.fields.quote.visibleWhen).toEqual({ field: "mode", is: ["convert"] })
    expect(meta.fields.lineEnding.visibleWhen).toEqual({ field: "mode", is: ["convert"] })
  })
})
