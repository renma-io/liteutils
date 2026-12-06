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

describe("case-converter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe("The Quiet Fox Writes A Small Note")
    expect(codeOf(result.blocks)).toEqual({
      kind: "code",
      language: "text",
      code: "The Quiet Fox Writes A Small Note",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Words", value: "7" },
      { label: "Characters", value: "33" },
    ])
  })

  it("matches known title and sentence cases", () => {
    expect(computeWith(definition, { text: "hello world", mode: "title" }).primaryText).toBe(
      "Hello World",
    )
    expect(
      computeWith(definition, {
        text: "hello WORLD. this is fine! next line",
        mode: "sentence",
      }).primaryText,
    ).toBe("Hello world. This is fine! Next line")
  })

  it("matches known code cases", () => {
    expect(computeWith(definition, { text: "Hello, world_fox", mode: "camel" }).primaryText).toBe(
      "helloWorldFox",
    )
    expect(computeWith(definition, { text: "Hello, world_fox", mode: "snake" }).primaryText).toBe(
      "hello_world_fox",
    )
    expect(computeWith(definition, { text: "Hello, world_fox", mode: "kebab" }).primaryText).toBe(
      "hello-world-fox",
    )
    expect(
      computeWith(definition, { text: "Hello, world_fox", mode: "constant" }).primaryText,
    ).toBe("HELLO_WORLD_FOX")
  })

  it("matches known upper and lower cases", () => {
    expect(computeWith(definition, { text: "Grüße, WORLD", mode: "upper" }).primaryText).toBe(
      "GRÜSSE, WORLD",
    )
    expect(computeWith(definition, { text: "Grüße, WORLD", mode: "lower" }).primaryText).toBe(
      "grüße, world",
    )
  })

  it("keeps empty input valid and answer-first", () => {
    const result = computeWith(definition, { text: "", mode: "upper" })
    expect(result.primaryText).toBe("")
    expect(codeOf(result.blocks).code).toBe("")
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Words", value: "0" },
      { label: "Characters", value: "0" },
    ])
  })

  it("maps every legacy mode and falls back to title", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("case-converter has no legacyOptions")
    for (const mode of [
      "upper",
      "lower",
      "title",
      "sentence",
      "camel",
      "snake",
      "kebab",
      "constant",
    ]) {
      expect(legacyOptions({ mode }, "case-converter")).toEqual({ mode })
    }
    expect(legacyOptions({}, "case-converter")).toEqual({ mode: "title" })
    expect(legacyOptions({ mode: "not-a-case" }, "case-converter")).toEqual({ mode: "title" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "case-converter",
      name: "Case Converter",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.mode).toMatchObject({ type: "choice", default: "title" })
  })
})
