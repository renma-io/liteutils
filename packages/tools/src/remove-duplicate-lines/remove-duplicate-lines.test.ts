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

describe("remove-duplicate-lines", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe("red\nblue\ngreen\namber")
    expect(codeOf(result.blocks).code).toBe("red\nblue\ngreen\namber")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines kept", value: "4" },
      { label: "Lines removed", value: "2" },
    ])
  })

  it("trims each kept line when asked", () => {
    const result = computeWith(definition, { text: " a\n a\nb ", trim: true })
    expect(result.primaryText).toBe("a\nb")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines kept", value: "2" },
      { label: "Lines removed", value: "1" },
    ])
  })

  it("ignores case without lowercasing the kept line", () => {
    const result = computeWith(definition, {
      text: "Alpha\nalpha\nBETA\nbeta\nGamma",
      ignoreCase: true,
    })
    expect(result.primaryText).toBe("Alpha\nBETA\nGamma")
  })

  it("combines trimming and case folding", () => {
    const result = computeWith(definition, {
      text: " Alpha \n alpha\nALPHA\nBeta",
      trim: true,
      ignoreCase: true,
    })
    expect(result.primaryText).toBe("Alpha\nBeta")
  })

  it("normalises CRLF line endings", () => {
    expect(computeWith(definition, { text: "a\r\nb\r\na" }).primaryText).toBe("a\nb")
  })

  it("dedupes repeated blank lines but keeps one", () => {
    expect(computeWith(definition, { text: "a\n\n\nb" }).primaryText).toBe("a\n\nb")
  })

  it("handles empty input without a notice", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.primaryText).toBe("")
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines kept", value: "0" },
      { label: "Lines removed", value: "0" },
    ])
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("remove-duplicate-lines has no legacyOptions")
    expect(legacyOptions({}, "remove-duplicate-lines")).toEqual({
      trim: false,
      ignoreCase: false,
    })
    expect(legacyOptions({ trim: "true", ignoreCase: "on" }, "remove-duplicate-lines")).toEqual({
      trim: true,
      ignoreCase: true,
    })
    expect(legacyOptions({ trim: "1", ignoreCase: "false" }, "remove-duplicate-lines")).toEqual({
      trim: true,
      ignoreCase: false,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "remove-duplicate-lines",
      name: "Remove Duplicate Lines",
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
    expect(meta.fields.trim).toMatchObject({ type: "toggle", default: false })
    expect(meta.fields.ignoreCase).toMatchObject({ type: "toggle", default: false })
  })
})
