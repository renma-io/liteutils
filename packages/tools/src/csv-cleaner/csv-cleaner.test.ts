import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks[0]
  if (block?.kind !== "table") throw new Error("the first block is not a table")
  return block as TableBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

const CLEANED = [
  "name,role,city,tags",
  "Ada Lovelace,Engineer,London,math|writing",
  "Grace Hopper,Admiral,New York,compilers",
].join("\n")

describe("csv-cleaner", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(CLEANED)
    expect(tableOf(result.blocks)).toMatchObject({
      kind: "table",
      csvName: "cleaned.csv",
      columns: [{ label: "name" }, { label: "role" }, { label: "city" }, { label: "tags" }],
      rows: [
        ["Ada Lovelace", "Engineer", "London", "math|writing"],
        ["Grace Hopper", "Admiral", "New York", "compilers"],
      ],
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Input rows", value: "3" },
      { label: "Output rows", value: "2" },
      { label: "Columns", value: "4" },
      { label: "Duplicates removed", value: "1" },
      { label: "Empty rows dropped", value: "0" },
    ])
    expect(codeOf(result.blocks)).toMatchObject({
      language: "csv",
      code: CLEANED,
      fileName: "cleaned.csv",
    })
  })

  it("renames headers and splits a selected column like the legacy cleaner", () => {
    const result = computeWith(definition, {
      text: [
        " name , role , city , tags ",
        " Ada Lovelace , Engineer , London , math|writing ",
        " Grace Hopper , Admiral , New York , compilers ",
      ].join("\n"),
      rename: "person,role,city,tags",
      splitColumns: "tags",
      splitDelimiter: "|",
    })

    expect(result.primaryText).toBe(
      [
        "person,role,city,tags 1,tags 2",
        "Ada Lovelace,Engineer,London,math,writing",
        "Grace Hopper,Admiral,New York,compilers,",
      ].join("\n"),
    )
    expect(tableOf(result.blocks).columns).toEqual([
      { label: "person" },
      { label: "role" },
      { label: "city" },
      { label: "tags 1" },
      { label: "tags 2" },
    ])
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Split columns", value: "1" })
  })

  it("honours the delimiter and keeps whitespace when trimming is off", () => {
    const result = computeWith(definition, {
      text: "a;b\n 1 ; 2 \n1;2",
      delimiter: ";",
      trim: false,
      dedupe: false,
    })
    expect(result.primaryText).toBe('a;b\n" 1 ";" 2 "\n1;2')
  })

  it("drops all-blank rows before and after cleaning", () => {
    const result = computeWith(definition, {
      text: "\nname,age\n\nAda,36\n \nGrace,37",
      rename: "person,years",
    })
    expect(result.primaryText).toBe("person,years\nAda,36\nGrace,37")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Input rows", value: "2" },
      { label: "Output rows", value: "2" },
      { label: "Columns", value: "2" },
      { label: "Duplicates removed", value: "0" },
      { label: "Empty rows dropped", value: "3" },
    ])
  })

  it("reports empty input, no rows and an unclosed quote without throwing", () => {
    expect(computeWith(definition, { text: "  " }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste CSV rows first.",
    })
    expect(computeWith(definition, { text: ",,\n,," }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No CSV rows were found.",
    })
    expect(computeWith(definition, { text: 'a,b\n"unclosed' }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That CSV could not be read.",
      body: "The CSV has an unclosed quoted field. Add the closing quote.",
    })
  })

  it("maps every old option and its defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("csv-cleaner has no legacyOptions")

    expect(legacyOptions({}, "csv-cleaner")).toEqual({
      delimiter: ",",
      trim: true,
      dropEmpty: true,
      dedupe: true,
      rename: "",
      splitColumns: "",
      splitDelimiter: "|",
    })
    expect(
      legacyOptions(
        {
          delimiter: "semicolon",
          trim: "false",
          dropEmpty: "0",
          dedupe: "off",
          rename: "person,role",
          splitColumns: "tags",
          splitDelimiter: "/",
        },
        "csv-cleaner",
      ),
    ).toEqual({
      delimiter: ";",
      trim: false,
      dropEmpty: false,
      dedupe: false,
      rename: "person,role",
      splitColumns: "tags",
      splitDelimiter: "/",
    })
    expect(legacyOptions({ delimiter: "tab" }, "csv-cleaner").delimiter).toBe("tab")
    expect(legacyOptions({ delimiter: "|" }, "csv-cleaner").delimiter).toBe(",")
  })

  it("ships the contract preset with complete copy and a chainable CSV output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "csv-cleaner",
      name: "CSV Cleaner",
      category: "data",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("csv")
    expect(meta.accepts).toEqual(["csv", "text"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.trim).toMatchObject({ type: "toggle", default: true })
    expect(meta.fields.splitDelimiter).toMatchObject({ type: "text", default: "|" })
  })
})
