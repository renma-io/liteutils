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

const sample = '{"name":"Liteutils","tools":12,"local":true}'

describe("json-formatter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      ["{", '  "name": "Liteutils",', '  "tools": 12,', '  "local": true', "}"].join("\n"),
    )
    expect(codeOf(result.blocks).language).toBe("json")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "5" },
      { label: "Characters", value: String(result.primaryText?.length) },
    ])
  })

  it("formats with four spaces and a tab", () => {
    expect(computeWith(definition, { text: '{"a":1}', indent: "4" }).primaryText).toBe(
      '{\n    "a": 1\n}',
    )
    expect(computeWith(definition, { text: '{"a":1}', indent: "tab" }).primaryText).toBe(
      '{\n\t"a": 1\n}',
    )
  })

  it("minifies without changing the values", () => {
    const result = computeWith(definition, {
      text: '{\n  "a": 1,\n  "b": [true, null]\n}',
      minify: true,
    })

    expect(result.primaryText).toBe('{"a":1,"b":[true,null]}')
  })

  it("keeps the key order from the input", () => {
    expect(computeWith(definition, { text: '{"b":1,"a":2}', minify: true }).primaryText).toBe(
      '{"b":1,"a":2}',
    )
  })

  it("returns a notice for empty input and invalid JSON", () => {
    expect(computeWith(definition, { text: " " }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste JSON first.",
    })
    expect(computeWith(definition, { text: '{"a":}' }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That JSON could not be read.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("json-formatter has no legacyOptions")

    expect(legacyOptions({}, "json-format")).toEqual({ indent: "2", minify: false })
    expect(legacyOptions({ indent: "4", minify: "true" }, "json-format")).toEqual({
      indent: "4",
      minify: true,
    })
    expect(legacyOptions({ indent: "tab", minify: "off" }, "json-format")).toEqual({
      indent: "tab",
      minify: false,
    })
    expect(legacyOptions({ indent: "bogus", minify: "on" }, "json-format")).toEqual({
      indent: "2",
      minify: true,
    })
  })

  it("ships the renamed preset with its legacy slug and complete copy", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "json-formatter",
      name: "JSON Formatter",
      category: "data",
      alsoIn: ["developer"],
      featured: true,
      legacySlugs: ["json-format"],
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("json")
    expect(meta.accepts).toEqual(["json", "text", "csv"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.indent).toMatchObject({ type: "choice", default: "2" })
    expect(meta.fields.minify).toMatchObject({ type: "toggle", default: false })
  })
})
