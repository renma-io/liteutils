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

describe("sort-lines", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe("apple\nbanana\ncherry\npear")
    expect(codeOf(result.blocks).code).toBe("apple\nbanana\ncherry\npear")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "4" },
      { label: "Longest line", value: "6" },
    ])
  })

  it("matches a known alphabetical sort with mixed case", () => {
    expect(computeWith(definition, { text: "banana\nApple\ncherry\napple" }).primaryText).toBe(
      "apple\nApple\nbanana\ncherry",
    )
  })

  it("folds case when asked", () => {
    expect(
      computeWith(definition, {
        text: "banana\nApple\ncherry\napple",
        ignoreCase: true,
      }).primaryText,
    ).toBe("Apple\napple\nbanana\ncherry")
  })

  it("sorts natural numbers by value", () => {
    expect(
      computeWith(definition, {
        text: "item10\nitem2\nitem1",
        order: "natural",
      }).primaryText,
    ).toBe("item1\nitem2\nitem10")
  })

  it("sorts numeric lines by their first number", () => {
    expect(
      computeWith(definition, {
        text: "10 cats\n2 dogs\n-1 fish\n1 bird",
        order: "numeric",
      }).primaryText,
    ).toBe("-1 fish\n1 bird\n2 dogs\n10 cats")
  })

  it("sorts by line length and reverses the tie order descending", () => {
    expect(
      computeWith(definition, {
        text: "bbb\na\ncc\ndddd\nee",
        order: "length",
      }).primaryText,
    ).toBe("a\ncc\nee\nbbb\ndddd")
    expect(
      computeWith(definition, {
        text: "bbb\na\ncc\ndddd\nee",
        order: "length",
        direction: "desc",
      }).primaryText,
    ).toBe("dddd\nbbb\nee\ncc\na")
  })

  it("sorts descending and normalises CRLF", () => {
    expect(computeWith(definition, { text: "a\r\nb\r\nc", direction: "desc" }).primaryText).toBe(
      "c\nb\na",
    )
  })

  it("handles empty input without a notice", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.primaryText).toBe("")
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "0" },
      { label: "Longest line", value: "0" },
    ])
  })

  it("maps every legacy option and its old fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("sort-lines has no legacyOptions")
    expect(legacyOptions({}, "sort-lines")).toEqual({
      order: "alphabetical",
      direction: "asc",
      ignoreCase: false,
    })
    expect(
      legacyOptions({ order: "natural", direction: "desc", ignoreCase: "true" }, "sort-lines"),
    ).toEqual({ order: "natural", direction: "desc", ignoreCase: true })
    expect(legacyOptions({ order: "bogus", direction: "sideways" }, "sort-lines")).toEqual({
      order: "alphabetical",
      direction: "asc",
      ignoreCase: false,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "sort-lines",
      name: "Sort Lines",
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
    expect(meta.fields.order).toMatchObject({ type: "choice", default: "alphabetical" })
    expect(meta.fields.direction).toMatchObject({ type: "choice", default: "asc" })
    expect(meta.fields.ignoreCase).toMatchObject({ type: "toggle", default: false })
  })
})
