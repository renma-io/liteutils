import { describe, expect, it } from "vitest"
import type { StatsBlock, TableBlock, TextBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const tableOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TableBlock => {
  const block = blocks[0]
  if (block?.kind !== "table") throw new Error("the first block is not a table block")
  return block as TableBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const textOf = (blocks: ReadonlyArray<{ readonly kind: string }>): TextBlock => {
  const block = blocks[0]
  if (block?.kind !== "text") throw new Error("the first block is not a text block")
  return block as TextBlock
}

describe("flashcards", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "Deck preview: 3 cards",
        "",
        "1. capital of France?",
        "   Paris",
        "",
        "2. largest planet?",
        "   Jupiter",
        "",
        "3. 2 + 2",
        "   4",
        "",
        "Preview only. Copy the cards if you want to keep them.",
      ].join("\n"),
    )
    expect(tableOf(result.blocks)).toMatchObject({
      kind: "table",
      title: "Study deck",
      rows: [
        ["1", "capital of France?", "Paris"],
        ["2", "largest planet?", "Jupiter"],
        ["3", "2 + 2", "4"],
      ],
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Cards", value: "3" },
      { label: "Lines", value: "3" },
      { label: "Skipped", value: "0" },
    ])
    expect(result.blocks.at(-1)).toMatchObject({
      kind: "code",
      language: "text",
      fileName: "study-cards.txt",
      code: result.primaryText,
    })
  })

  it("keeps the legacy skipped-line count and display dash", () => {
    const result = computeWith(definition, {
      text: "one | 1\nno separator\n  | no question\nthree |",
    })
    expect(result.primaryText).toBe(
      [
        "Deck preview: 2 cards · 2 lines skipped",
        "",
        "1. one",
        "   1",
        "",
        "2. three",
        "   —",
        "",
        "Preview only. Copy the cards if you want to keep them.",
      ].join("\n"),
    )
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Cards", value: "2" },
      { label: "Lines", value: "4" },
      { label: "Skipped", value: "2" },
    ])
  })

  it("uses a custom separator and trims the question and answer", () => {
    const result = computeWith(definition, {
      text: "  What is 2 + 2?  ::  4  \nSecond :: fifth",
      separator: "::",
    })
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "What is 2 + 2?", "4"],
      ["2", "Second", "fifth"],
    ])
  })

  it("returns the old empty-deck prompt when no line has a card", () => {
    const result = computeWith(definition, { text: "just a note", separator: "|" })
    expect(result.primaryText).toBe("Add one card per line as: question | answer")
    expect(textOf(result.blocks).text).toBe("Add one card per line as: question | answer")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Cards", value: "0" },
      { label: "Lines", value: "1" },
      { label: "Skipped", value: "1" },
    ])
  })

  it("treats an empty textarea and an empty separator like the legacy page", () => {
    const empty = computeWith(definition, { text: "" })
    expect(empty.primaryText).toBe("Add one card per line as: question | answer")
    expect(statsOf(empty.blocks).items).toEqual([
      { label: "Cards", value: "0" },
      { label: "Lines", value: "0" },
      { label: "Skipped", value: "0" },
    ])
    const fallback = computeWith(definition, { text: "Q | A", separator: "" })
    expect(tableOf(fallback.blocks).rows).toEqual([["1", "Q", "A"]])
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("flashcards has no legacyOptions")
    expect(legacyOptions({}, "flashcards")).toEqual({ separator: "|" })
    expect(legacyOptions({ separator: "" }, "flashcards")).toEqual({ separator: "|" })
    expect(legacyOptions({ separator: "::" }, "flashcards")).toEqual({ separator: "::" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "flashcards",
      name: "Study Cards",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true, multiline: true })
    expect(meta.fields.separator).toMatchObject({ type: "text", default: "|" })
  })
})
