import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const sample = ["name,age", "Ada,36", "Grace,85"].join("\n")

describe("csv-to-json", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      JSON.stringify(
        [
          { name: "Ada", age: "36" },
          { name: "Grace", age: "85" },
        ],
        null,
        2,
      ),
    )
    expect(codeOf(result.blocks).language).toBe("json")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Rows", value: "2" },
      { label: "Columns", value: "2" },
      { label: "Types", value: "Text" },
    ])
  })

  it("keeps the legacy strings when type inference is off", () => {
    const result = computeWith(definition, { text: sample })

    expect(JSON.parse(result.primaryText ?? "null")).toEqual([
      { name: "Ada", age: "36" },
      { name: "Grace", age: "85" },
    ])
  })

  it("infers numbers and booleans and keeps quoted delimiters", () => {
    const text = [
      "name,age,active,note",
      'Ada,36,true,"Wrote the first program."',
      'Grace,85,false,"COBOL, compilers, and ships."',
    ].join("\n")
    const result = computeWith(definition, { text, inferTypes: true })

    expect(JSON.parse(result.primaryText ?? "null")).toEqual([
      {
        name: "Ada",
        age: 36,
        active: true,
        note: "Wrote the first program.",
      },
      {
        name: "Grace",
        age: 85,
        active: false,
        note: "COBOL, compilers, and ships.",
      },
    ])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Rows", value: "2" },
      { label: "Columns", value: "4" },
      { label: "Types", value: "Inferred" },
    ])
  })

  it("reads semicolon files and drops blank rows", () => {
    const result = computeWith(definition, {
      text: "name;age\r\n\r\nAda;36\r\nGrace;85\r\n",
      delimiter: ";",
    })

    expect(JSON.parse(result.primaryText ?? "null")).toEqual([
      { name: "Ada", age: "36" },
      { name: "Grace", age: "85" },
    ])
  })

  it("gives blank and duplicate headers stable names", () => {
    const result = computeWith(definition, {
      text: "name,,name\nAda,x,Bob",
    })

    expect(Object.keys(JSON.parse(result.primaryText ?? "null")[0] ?? {})).toEqual([
      "name",
      "column2",
      "name_2",
    ])
  })

  it("returns a notice for empty input and an unclosed quote", () => {
    expect(computeWith(definition, { text: "   " }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste CSV rows first.",
    })
    expect(computeWith(definition, { text: 'name,note\nAda,"open' }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That CSV could not be read.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("csv-to-json has no legacyOptions")

    expect(legacyOptions({}, "csv-to-json")).toEqual({ delimiter: ",", inferTypes: false })
    expect(legacyOptions({ delimiter: "semicolon", inferTypes: "true" }, "csv-to-json")).toEqual({
      delimiter: ";",
      inferTypes: true,
    })
    expect(legacyOptions({ delimiter: "tab", inferTypes: "off" }, "csv-to-json")).toEqual({
      delimiter: "tab",
      inferTypes: false,
    })
    expect(legacyOptions({ delimiter: "bogus", inferTypes: "on" }, "csv-to-json")).toEqual({
      delimiter: ",",
      inferTypes: true,
    })
  })

  it("ships the contract preset with complete copy and a chainable JSON output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "csv-to-json",
      name: "CSV to JSON",
      category: "data",
      alsoIn: ["developer"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("json")
    expect(meta.accepts).toEqual(["csv", "json", "text"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.delimiter).toMatchObject({ type: "choice", default: "," })
    expect(meta.fields.inferTypes).toMatchObject({ type: "toggle", default: false })
  })
})
