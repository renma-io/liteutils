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

const sample = JSON.stringify([
  { name: "Ada", age: 36 },
  { name: "Grace", age: 85 },
])

describe("json-to-csv", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("name,age\nAda,36\nGrace,85")
    expect(codeOf(result.blocks).language).toBe("csv")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Rows", value: "2" },
      { label: "Columns", value: "2" },
    ])
  })

  it("flattens nested objects and arrays into dot paths", () => {
    const text = JSON.stringify([
      {
        name: "Ada Lovelace",
        age: 36,
        tags: ["math", "writing"],
        address: { city: "London" },
      },
      { name: "Grace Hopper", age: 85, tags: ["compilers"], address: { city: "New York" } },
    ])
    const result = computeWith(definition, { text })

    expect(result.primaryText).toBe(
      [
        "name,age,tags.0,tags.1,address.city",
        "Ada Lovelace,36,math,writing,London",
        "Grace Hopper,85,compilers,,New York",
      ].join("\n"),
    )
  })

  it("quotes cells with commas, quotes and line breaks", () => {
    const text = JSON.stringify([{ name: 'He said "hi", ok', note: "two\nlines" }])
    const result = computeWith(definition, { text })

    expect(result.primaryText).toBe('name,note\n"He said ""hi"", ok","two\nlines"')
  })

  it("uses a semicolon or a tab when asked", () => {
    expect(computeWith(definition, { text: sample, delimiter: ";" }).primaryText).toBe(
      "name;age\nAda;36\nGrace;85",
    )
    expect(computeWith(definition, { text: sample, delimiter: "tab" }).primaryText).toBe(
      "name\tage\nAda\t36\nGrace\t85",
    )
  })

  it("treats one object as one row", () => {
    expect(computeWith(definition, { text: '{"a":1,"b":2}' }).primaryText).toBe("a,b\n1,2")
  })

  it("returns a notice for empty input, invalid JSON and an empty array", () => {
    expect(computeWith(definition, { text: " " }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste a JSON array first.",
    })
    expect(computeWith(definition, { text: "[{" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That JSON could not be read.",
    })
    expect(computeWith(definition, { text: "[]" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The JSON array is empty. Add at least one row.",
    })
  })

  it("maps every legacy option and its fallback", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("json-to-csv has no legacyOptions")

    expect(legacyOptions({}, "json-to-csv")).toEqual({ delimiter: "," })
    expect(legacyOptions({ delimiter: "semicolon" }, "json-to-csv")).toEqual({ delimiter: ";" })
    expect(legacyOptions({ delimiter: "tab" }, "json-to-csv")).toEqual({ delimiter: "tab" })
    expect(legacyOptions({ delimiter: "bogus" }, "json-to-csv")).toEqual({ delimiter: "," })
  })

  it("ships the contract preset with complete copy and a chainable CSV output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "json-to-csv",
      name: "JSON to CSV",
      category: "data",
      alsoIn: ["developer"],
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("csv")
    expect(meta.accepts).toEqual(["json", "csv", "text"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.delimiter).toMatchObject({ type: "choice", default: "," })
  })
})
