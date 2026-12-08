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

describe("text-cleaner", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText).toBe('"Lemon tart" - a favourite\nSecond line')
    expect(codeOf(result.blocks).code).toBe('"Lemon tart" - a favourite\nSecond line')
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "2" },
      { label: "Characters", value: "38" },
      { label: "Blank lines removed", value: "1" },
      { label: "Duplicate lines removed", value: "1" },
    ])
  })

  it("cleans curly punctuation, ellipses and invisible spaces", () => {
    const result = computeWith(definition, {
      text: "\u201cA\u201d \u2014 b\u2026\u00A0c\u200B",
    })
    expect(result.primaryText).toBe('"A" - b... c')
  })

  it("sorts and dedupes only when those toggles are on", () => {
    expect(
      computeWith(definition, { text: "b\na\nb", sort: true, dedupe: false }).primaryText,
    ).toBe("a\nb\nb")
    const deduped = computeWith(definition, { text: "b\na\nb", sort: true })
    expect(deduped.primaryText).toBe("a\nb")
    expect(statsOf(deduped.blocks).items).toContainEqual({
      label: "Duplicate lines removed",
      value: "1",
    })
  })

  it("trims the edges exactly like the v1 transform", () => {
    expect(computeWith(definition, { text: "  a \n b  ", operation: "trim" }).primaryText).toBe(
      "a \n b",
    )
  })

  it("trims every line for the Trim Whitespace preset", () => {
    const result = computeWith(definition, {
      text: "  alpha  \n\tbeta\t\n\n  gamma",
      operation: "trim",
      trimEachLine: true,
    })
    expect(result.primaryText).toBe("alpha\nbeta\n\ngamma")
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Characters trimmed",
      value: "8",
    })
  })

  it("collapses spaces and tabs exactly like the v1 transform", () => {
    expect(
      computeWith(definition, {
        text: "a  \t b\nc   d",
        operation: "collapse-spaces",
      }).primaryText,
    ).toBe("a b\nc d")
  })

  it("removes whitespace-only lines exactly like the v1 transform", () => {
    expect(
      computeWith(definition, {
        text: "a\n \n\nb\nc",
        operation: "remove-blank-lines",
      }).primaryText,
    ).toBe("a\nb\nc")
    // The v1 transform splits on \n and keeps the \r on non-blank lines.
    expect(
      computeWith(definition, {
        text: "a\r\n\r\nb",
        operation: "remove-blank-lines",
      }).primaryText,
    ).toBe("a\r\nb")
  })

  it("handles empty input for every operation without a notice", () => {
    for (const operation of [
      "clean",
      "trim",
      "collapse-spaces",
      "remove-blank-lines",
    ] as const) {
      const result = computeWith(definition, { text: "", operation })
      expect(result.primaryText).toBe("")
      expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
      expect(statsOf(result.blocks).items).toEqual([
        { label: "Lines", value: "0" },
        { label: "Characters", value: "0" },
      ])
    }
  })

  it("adds the three dedicated cleanup presets without changing the legacy one", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name])).toEqual([
      ["text-cleaner", "Text Cleaner"],
      ["remove-empty-lines", "Remove Empty Lines"],
      ["remove-extra-spaces", "Remove Extra Spaces"],
      ["trim-whitespace", "Trim Whitespace"],
    ])
    expect(meta.presets[1]?.locked).toEqual({ operation: "remove-blank-lines" })
    expect(meta.presets[2]?.locked).toEqual({ operation: "collapse-spaces" })
    expect(meta.presets[3]?.locked).toEqual({ operation: "trim", trimEachLine: true })
    for (const preset of meta.presets.slice(1)) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("text-cleaner has no legacyOptions")
    expect(legacyOptions({}, "text-cleaner")).toEqual({
      operation: "clean",
      trimEachLine: false,
      trim: true,
      removeEmpty: true,
      punctuation: true,
      collapseSpaces: true,
      dedupe: true,
      sort: false,
    })
    expect(
      legacyOptions(
        {
          trim: "false",
          removeEmpty: "0",
          punctuation: "off",
          collapseSpaces: "false",
          dedupe: "false",
          sort: "true",
        },
        "text-cleaner",
      ),
    ).toEqual({
      operation: "clean",
      trimEachLine: false,
      trim: false,
      removeEmpty: false,
      punctuation: false,
      collapseSpaces: false,
      dedupe: false,
      sort: true,
    })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "text-cleaner",
      name: "Text Cleaner",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown", "csv"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.operation).toMatchObject({ type: "choice", default: "clean" })
    expect(meta.fields.trim).toMatchObject({ type: "toggle", default: true })
    expect(meta.fields.sort).toMatchObject({ type: "toggle", default: false })
  })
})
