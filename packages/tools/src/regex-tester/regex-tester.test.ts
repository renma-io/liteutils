import { describe, expect, it } from "vitest"
import type { CodeBlock, MetricBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const metricOf = (blocks: ReadonlyArray<{ readonly kind: string }>): MetricBlock => {
  const block = blocks[0]
  if (block?.kind !== "metric") throw new Error("the first block is not a metric")
  return block as MetricBlock
}

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

describe("regex-tester", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      "Built in [2024], shipped in [2026]. The [2025] draft stayed local.",
    )
    expect(metricOf(result.blocks)).toMatchObject({
      label: "Matches",
      value: "3",
      caption: "/\\d{4}/g in 60 characters",
    })
    expect(tableOf(result.blocks)).toMatchObject({
      csvName: "regex-matches.csv",
      rows: [
        ["1", "1:10", "9–13", '"2024"', "—"],
        ["2", "1:27", "26–30", '"2026"', "—"],
        ["3", "1:37", "36–40", '"2025"', "—"],
      ],
    })
    expect(codeOf(result.blocks)).toMatchObject({
      language: "text",
      code: "Built in [2024], shipped in [2026]. The [2025] draft stayed local.",
      fileName: "replaced.txt",
    })
  })

  it("ships the Regex Patterns library with an email starter and no rewrite", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "regex-library")
    expect(preset).toMatchObject({
      name: "Regex Patterns",
      category: "developer",
      defaults: { library: "email", replacement: "" },
    })
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)

    const results = runPresetDefaults(definition)
    const library = results[1]
    if (library === undefined) throw new Error("the library preset produced no result")
    expect(library.primaryText).toContain("ada@example.com")
    expect(library.primaryText).toContain("support@liteutils.site")
    expect(metricOf(library.blocks).value).toBe("2")
    expect(tableOf(library.blocks).rows.map((row) => row[3])).toEqual([
      '"ada@example.com"',
      '"support@liteutils.site"',
    ])
    expect(library.blocks.some((block) => block.kind === "code")).toBe(false)
  })

  it("switches to another library pattern and ignores the custom fields", () => {
    const result = computeWith(definition, {
      library: "url",
      text: "See https://example.com/a and http://example.org/b.",
      pattern: "never-used",
      flags: "g",
      replacement: "",
    })
    expect(metricOf(result.blocks).value).toBe("2")
    expect(result.primaryText).toContain("https://example.com/a")
  })

  it("shows capture groups and supports group references in the replacement", () => {
    const result = computeWith(definition, {
      text: "Ada Lovelace, Grace Hopper",
      pattern: "(\\w+) (\\w+)",
      flags: "g",
      replacement: "$2, $1",
    })

    expect(result.primaryText).toBe("Lovelace, Ada, Hopper, Grace")
    expect(metricOf(result.blocks).value).toBe("2")
    expect(tableOf(result.blocks).rows[0]).toEqual([
      "1",
      "1:1",
      "0–12",
      '"Ada Lovelace"',
      "$1=Ada, $2=Lovelace",
    ])
  })

  it("adds the global flag to a supplied non-global set", () => {
    const result = computeWith(definition, {
      text: "Ada ada ADA",
      pattern: "ada",
      flags: "i",
      replacement: "x",
    })

    expect(metricOf(result.blocks).caption).toBe("/ada/gi in 11 characters")
    expect(metricOf(result.blocks).value).toBe("3")
    expect(result.primaryText).toBe("x x x")
  })

  it("leaves the text untouched when no replacement is entered", () => {
    const text = "One 2 three 4"
    const result = computeWith(definition, { text, pattern: "\\d", replacement: "" })
    expect(result.primaryText).toBe(text)
    expect(result.blocks.some((block) => block.kind === "code")).toBe(false)
  })

  it("reports no matches without throwing", () => {
    const result = computeWith(definition, {
      text: "no years here",
      pattern: "\\d{4}",
      replacement: "[$&]",
    })
    expect(metricOf(result.blocks).value).toBe("0")
    expect(result.blocks[1]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "No matches.",
    })
    expect(result.primaryText).toBe("no years here")
  })

  it("returns a notice for an invalid pattern or flag", () => {
    expect(computeWith(definition, { pattern: "(", flags: "g" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That regular expression could not be read.",
    })
    expect(computeWith(definition, { pattern: "a", flags: "gz" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      body: "Check the pattern and flags. Unknown regular expression flag: z",
    })
  })

  it("maps the old fields and their defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("regex-tester has no legacyOptions")

    expect(legacyOptions({}, "regex-tester")).toEqual({
      pattern: "\\d{4}",
      flags: "g",
      replacement: "[$&]",
    })
    expect(
      legacyOptions({ pattern: "(\\w+)", flags: "gi", replacement: "<$1>" }, "regex-tester"),
    ).toEqual({ pattern: "(\\w+)", flags: "gi", replacement: "<$1>" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "regex-tester",
      name: "Regex Tester",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.pattern).toMatchObject({ type: "text", default: "\\d{4}" })
    expect(meta.fields.flags).toMatchObject({ type: "text", default: "g" })
    expect(meta.fields.replacement).toMatchObject({ type: "text", default: "[$&]" })
  })
})
