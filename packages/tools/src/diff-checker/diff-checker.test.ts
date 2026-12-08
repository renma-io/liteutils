import { describe, expect, it } from "vitest"
import type { DiffBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition, { canonicalJson } from "./index.ts"
import { meta } from "./meta.ts"

const diffOf = (blocks: ReadonlyArray<{ readonly kind: string }>): DiffBlock => {
  const block = blocks[0]
  if (block?.kind !== "diff") throw new Error("the first block is not a diff block")
  return block as DiffBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block as NoticeBlock
}

describe("text-diff", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "+1 -1 · 1 hunk · 5 → 5 lines",
        "",
        "--- original",
        "+++ revised",
        "@@ -1,5 +1,5 @@",
        " const total = price * quantity;",
        " if (total > 100) {",
        '-  console.log("Large order");',
        "+  console.log(`Large order: ${total}`);",
        " }",
        " return total;",
      ].join("\n"),
    )
    expect(diffOf(result.blocks).lines).toEqual([
      { op: "same", text: "const total = price * quantity;" },
      { op: "same", text: "if (total > 100) {" },
      { op: "del", text: '  console.log("Large order");' },
      { op: "add", text: "  console.log(`Large order: ${total}`);" },
      { op: "same", text: "}" },
      { op: "same", text: "return total;" },
    ])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Additions", value: "1" },
      { label: "Deletions", value: "1" },
      { label: "Hunks", value: "1" },
      { label: "Lines", value: "5 → 5" },
    ])
  })

  it("reports identical inputs without inventing a hunk", () => {
    const result = computeWith(definition, { before: "a\nb", after: "a\nb" })
    expect(result.primaryText).toBe("No differences. 2 lines compared.")
    expect(diffOf(result.blocks).lines).toEqual([
      { op: "same", text: "a" },
      { op: "same", text: "b" },
    ])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines compared", value: "2" },
      { label: "Additions", value: "0" },
      { label: "Deletions", value: "0" },
      { label: "Hunks", value: "0" },
    ])
    expect(noticeOf(result.blocks)).toMatchObject({ kind: "notice", tone: "info" })
  })

  it("ignores whitespace without changing the displayed lines", () => {
    const result = computeWith(definition, {
      before: "a  b\n c",
      after: "a b\nc",
      ignoreWhitespace: true,
    })
    expect(result.primaryText).toBe("No differences after ignoring whitespace. 2 lines compared.")
    expect(diffOf(result.blocks).lines).toEqual([
      { op: "same", text: "a  b" },
      { op: "same", text: " c" },
    ])
  })

  it("handles a one-sided version, including an empty original", () => {
    const added = computeWith(definition, { before: "", after: "a\nb" })
    expect(added.primaryText).toBe(
      [
        "+2 -0 · 1 hunk · 0 → 2 lines",
        "",
        "--- original",
        "+++ revised",
        "@@ -1,0 +1,2 @@",
        "+a",
        "+b",
      ].join("\n"),
    )
    expect(statsOf(added.blocks).items[3]).toEqual({ label: "Lines", value: "0 → 2" })

    const removed = computeWith(definition, { before: "a\nb", after: "" })
    expect(removed.primaryText).toContain("@@ -1,2 +1,0 @@")
    expect(removed.primaryText).toContain("-a")
    expect(removed.primaryText).toContain("-b")
  })

  it("normalises CRLF and treats a single empty line as one compared line", () => {
    const result = computeWith(definition, { before: "a\r\nb", after: "a\nb" })
    expect(result.primaryText).toBe("No differences. 2 lines compared.")
    const blank = computeWith(definition, { before: "\n", after: "\n" })
    expect(blank.primaryText).toBe("No differences. 2 lines compared.")
  })

  it("rejects two empty panes with a readable notice", () => {
    const result = computeWith(definition, { before: "", after: "" })
    expect(result.primaryText).toBeUndefined()
    expect(result.blocks).toHaveLength(1)
    expect(noticeOf(result.blocks)).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("text-diff has no legacyOptions")
    expect(legacyOptions({}, "text-diff")).toEqual({
      before: "",
      after: "",
      mode: "text",
      ignoreWhitespace: false,
    })
    expect(
      legacyOptions({ before: "one", after: "two", ignoreWhitespace: "true" }, "text-diff"),
    ).toEqual({ before: "one", after: "two", mode: "text", ignoreWhitespace: true })
    expect(
      legacyOptions({ before: "one", after: "two", ignoreWhitespace: "off" }, "text-diff"),
    ).toEqual({ before: "one", after: "two", mode: "text", ignoreWhitespace: false })
  })

  it("declares the four inventory presets with exact categories and cross-listings", () => {
    expect(definition.meta).toBe(meta)
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["text-diff", "Text Diff", "text", []],
      ["diff-checker", "Diff Checker", "developer", []],
      ["json-diff", "JSON Diff", "data", ["developer"]],
      ["markdown-diff", "Markdown Diff", "text", []],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
    }
    expect(meta.presets.find((preset) => preset.slug === "json-diff")).toMatchObject({
      locked: { mode: "json" },
    })
    expect(meta.presets.find((preset) => preset.slug === "markdown-diff")).toMatchObject({
      locked: { mode: "text", ignoreWhitespace: true },
    })
    expect(meta.output).toBe("text")
    expect(meta.fields.before).toMatchObject({ type: "text", multiline: true })
    expect(meta.fields.ignoreWhitespace).toMatchObject({ type: "toggle", default: false })
  })

  it("canonicalises JSON key order before comparing", () => {
    const sorted = canonicalJson('{"b":2,"a":{"d":4,"c":3}}')
    expect(sorted).toEqual({
      ok: true,
      text: JSON.stringify({ a: { c: 3, d: 4 }, b: 2 }, null, 2),
    })
    expect(canonicalJson("{")).toMatchObject({ ok: false })

    const identical = computeWith(definition, {
      mode: "json",
      before: '{"b":2,"a":1}',
      after: '{"a":1,"b":2}',
    })
    expect(identical.primaryText).toBe("No differences in these JSON values. 4 lines compared.")
    expect(noticeOf(identical.blocks).title).toBe("No differences after sorting JSON keys.")

    const changed = computeWith(definition, {
      mode: "json",
      before: '{"a":1,"b":2}',
      after: '{"a":1,"b":3}',
    })
    expect(changed.primaryText).toContain('-  "b": 2')
    expect(changed.primaryText).toContain('+  "b": 3')
  })

  it("returns parser notices for invalid JSON on either side", () => {
    const original = computeWith(definition, { mode: "json", before: "{", after: "{}" })
    expect(noticeOf(original.blocks)).toMatchObject({ tone: "error" })
    expect(noticeOf(original.blocks).title).toBe("The original is not valid JSON.")
    const revised = computeWith(definition, { mode: "json", before: "{}", after: "{" })
    expect(noticeOf(revised.blocks).title).toBe("The revised version is not valid JSON.")
  })
})
