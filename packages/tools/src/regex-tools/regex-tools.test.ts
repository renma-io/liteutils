import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const first = <T extends { readonly kind: string }>(
  blocks: ReadonlyArray<{ readonly kind: string }>,
  kind: T["kind"],
): T => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as T
}

const noticeTitle = (result: ReturnType<typeof computeWith>): string => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block.title
}

describe("regex-tools", () => {
  it("covers the three inventory rows with locked modes", () => {
    expect(meta.id).toBe("regex-tools")
    expect(meta.kind).toBe("compute")
    expect(meta.presets.map((preset) => preset.slug)).toEqual([
      "regex-escape",
      "regex-match-extractor",
      "regex-splitter",
    ])
    expect(meta.presets.map((preset) => preset.name)).toEqual([
      "Regex Escape",
      "Regex Match Extractor",
      "Regex Splitter",
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual([
      "escape",
      "extract",
      "split",
    ])
    for (const preset of meta.presets) {
      expect(preset.category).toBe("developer")
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(3)
    expect(results[0]?.primaryText).toBe(
      "Ada Lovelace, Grace Hopper, Katherine Johnson \\(v1\\.2\\)",
    )
    const extract = results[1]
    if (extract === undefined) throw new Error("the extractor produced no result")
    expect(first<MetricBlock>(extract.blocks, "metric")).toMatchObject({
      label: "Matches",
      value: "2",
    })
    const split = results[2]
    if (split === undefined) throw new Error("the splitter produced no result")
    expect(split.primaryText).toBe("Ada Lovelace\nGrace Hopper\nKatherine Johnson (v1.2)")
    expect(first<MetricBlock>(split.blocks, "metric").value).toBe("3")
  })

  it("escapes every JavaScript metacharacter", () => {
    const result = computeWith(definition, {
      mode: "escape",
      text: "a.b*c [x] (y) {z} +?^$|\\",
    })
    expect(result.primaryText).toBe("a\\.b\\*c \\[x\\] \\(y\\) \\{z\\} \\+\\?\\^\\$\\|\\\\")
    expect(first<CodeBlock>(result.blocks, "code").code).toBe(result.primaryText)
  })

  it("lists numbered and named capture groups", () => {
    const result = computeWith(definition, {
      mode: "extract",
      text: "Ada Lovelace, Grace Hopper",
      pattern: "(?<first>\\w+)\\s+(\\w+)",
      flags: "g",
    })
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows).toHaveLength(2)
    expect(table.rows[0]?.[4]).toBe("$1=Ada, $2=Lovelace, first=Ada")
    expect(result.primaryText).toBe("Ada Lovelace\nGrace Hopper")
  })

  it("splits with and without the separators", () => {
    const plain = computeWith(definition, {
      mode: "split",
      text: "a, b, c",
      pattern: ",\\s*",
      keepDelimiters: false,
    })
    expect(plain.primaryText).toBe("a\nb\nc")
    const kept = computeWith(definition, {
      mode: "split",
      text: "a, b, c",
      pattern: ",\\s*",
      keepDelimiters: true,
    })
    expect(kept.primaryText).toBe("a\n, \nb\n, \nc")
  })

  it("returns notices for empty text, a bad pattern and an unknown flag", () => {
    expect(noticeTitle(computeWith(definition, { mode: "escape", text: "" }))).toBe(
      "Enter the text to escape.",
    )
    expect(
      noticeTitle(
        computeWith(definition, { mode: "extract", text: "abc", pattern: "[", flags: "g" }),
      ),
    ).toBe("That regular expression could not be read.")
    expect(
      noticeTitle(
        computeWith(definition, { mode: "split", text: "abc", pattern: "b", flags: "q" }),
      ),
    ).toBe("That regular expression could not be read.")
  })

  it("maps the legacy option record with safe fallbacks", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("regex-tools has no legacyOptions")
    expect(legacy({}, "regex-escape")).toEqual({
      mode: "extract",
      text: "Ada Lovelace, Grace Hopper, Katherine Johnson (v1.2)",
      pattern: ",\\s*",
      flags: "g",
      keepDelimiters: false,
    })
    expect(
      legacy(
        { mode: "split", text: "a|b", pattern: "\\|", flags: "i", keepDelimiters: "on" },
        "regex-splitter",
      ),
    ).toMatchObject({
      mode: "split",
      text: "a|b",
      pattern: "\\|",
      flags: "i",
      keepDelimiters: true,
    })
  })
})
