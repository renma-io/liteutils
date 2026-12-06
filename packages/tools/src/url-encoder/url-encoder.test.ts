import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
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

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks.find((candidate) => candidate.kind === "table")
  if (block?.kind !== "table") throw new Error("the result has no table block")
  return block as TableBlock
}

describe("url-encoder", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const encoder = results[0]
    const decoder = results[1]
    if (encoder === undefined || decoder === undefined) {
      throw new Error("a preset produced no result")
    }

    expect(encoder.primaryText).toBe("a%20b%26c")
    expect(codeOf(encoder.blocks)).toMatchObject({
      language: "text",
      code: "a%20b%26c",
      fileName: "encoded.txt",
    })
    expect(statsOf(encoder.blocks).items).toEqual([
      { label: "Scope", value: "Component or value" },
      { label: "Length", value: "5 → 9 characters" },
      { label: "Spaces", value: "As %20" },
    ])

    expect(decoder.primaryText).toBe("a b+c")
    expect(codeOf(decoder.blocks)).toMatchObject({
      language: "text",
      code: "a b+c",
      fileName: "decoded.txt",
    })
    expect(statsOf(decoder.blocks).items).toEqual([
      { label: "Scope", value: "Component or value" },
      { label: "Length", value: "9 → 5 characters" },
      { label: "Plus signs", value: "Spaces" },
    ])
  })

  it("encodes a full URL and lists its query values", () => {
    const result = computeWith(definition, {
      text: "https://example.com/a b?q=one two&x=1",
      direction: "encode",
      mode: "full",
      spaceAsPlus: true,
    })

    expect(result.primaryText).toBe("https://example.com/a+b?q=one+two&x=1")
    expect(tableOf(result.blocks).rows).toEqual([
      ["q", "one two"],
      ["x", "1"],
    ])
  })

  it("decodes a full URL, its query and its fragment", () => {
    const result = computeWith(definition, {
      text: "https://example.com/a%20b?q=one+two&x=1#frag%20ment",
      direction: "decode",
      mode: "full",
      plusAsSpace: true,
    })

    expect(result.primaryText).toBe("https://example.com/a b?q=one two&x=1#frag ment")
    expect(tableOf(result.blocks).rows).toEqual([
      ["q", "one two"],
      ["x", "1"],
    ])
  })

  it("keeps plus signs literal when the decoder option is off", () => {
    expect(
      computeWith(definition, {
        text: "a+b",
        direction: "decode",
        plusAsSpace: false,
      }).primaryText,
    ).toBe("a+b")
  })

  it("leaves a broken escape unchanged instead of throwing", () => {
    const result = computeWith(definition, { text: "%E0%A4%A", direction: "decode" })
    expect(result.primaryText).toBe("%E0%A4%A")
  })

  it("returns a notice for empty input or an unencodable character", () => {
    expect(computeWith(definition, { text: " ", direction: "encode" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste text or a URL to encode.",
    })
    expect(
      computeWith(definition, { text: "\uD800", direction: "encode" }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "This text cannot be percent-encoded.",
    })
  })

  it("maps both old slugs and their option defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("url-encoder has no legacyOptions")

    expect(legacyOptions({}, "url-encoder")).toEqual({
      direction: "encode",
      mode: "component",
      spaceAsPlus: false,
    })
    expect(legacyOptions({ mode: "full", spaceAsPlus: "true" }, "url-encoder")).toEqual({
      direction: "encode",
      mode: "full",
      spaceAsPlus: true,
    })
    expect(legacyOptions({}, "url-decoder")).toEqual({
      direction: "decode",
      mode: "component",
      plusAsSpace: true,
    })
    expect(legacyOptions({ mode: "full", plusAsSpace: "false" }, "url-decoder")).toEqual({
      direction: "decode",
      mode: "full",
      plusAsSpace: false,
    })
  })

  it("ships the contract presets with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    expect(meta.presets).toHaveLength(2)
    const [encoder, decoder] = meta.presets
    if (encoder === undefined || decoder === undefined) throw new Error("missing presets")

    for (const preset of [encoder, decoder]) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
      expect(preset.legacySlugs).toEqual([])
    }
    expect(encoder).toMatchObject({
      slug: "url-encoder",
      name: "URL Encoder",
      category: "developer",
      locked: { direction: "encode" },
    })
    expect(decoder).toMatchObject({
      slug: "url-decoder",
      name: "URL Decoder",
      category: "developer",
      locked: { direction: "decode" },
    })
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "component" })
    expect(meta.fields.spaceAsPlus).toMatchObject({ type: "toggle", default: false })
    expect(meta.fields.plusAsSpace).toMatchObject({ type: "toggle", default: true })
  })
})
