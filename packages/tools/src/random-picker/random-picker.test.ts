import { describe, expect, it } from "vitest"
import type { ListBlock, StatsBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const listOf = (blocks: ReadonlyArray<{ readonly kind: string }>): ListBlock => {
  const block = blocks[0]
  if (block?.kind !== "list") throw new Error("the first block is not a list")
  return block as ListBlock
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

describe("random-picker", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition, { random: () => 0.5 })
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("Bob")
    expect(listOf(result.blocks).items).toEqual([{ primary: "Bob" }])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Entered", value: "3" },
      { label: "Picked", value: "1" },
      { label: "Random source", value: "Browser crypto" },
    ])
    expect(result.blocks[2]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Picked locally.",
      body: "3 entered · 1 picked with secure random values. Nothing is sent anywhere.",
    })
  })

  it("uses the supplied random source for the shuffle", () => {
    const result = computeWith(definition, {}, { random: () => 0 })
    expect(result.primaryText).toBe("Bob")
    expect(listOf(result.blocks).items).toEqual([{ primary: "Bob" }])
  })

  it("rejects a 32-bit value outside the unbiased range", () => {
    let calls = 0
    const random = () => {
      calls += 1
      return calls === 1 ? 0.9999999999999999 : 0.5
    }
    const result = computeWith(definition, { count: 3 }, { random })

    expect(calls).toBe(3)
    expect(result.primaryText).toBe("Bob\nAlice\nCara")
  })

  it("shows the full shuffle when every entry is a winner", () => {
    const result = computeWith(definition, { count: 3 }, { random: () => 0.5 })

    expect(result.primaryText).toBe("Bob\nAlice\nCara")
    expect(listOf(result.blocks).items).toEqual([
      { primary: "Bob" },
      { primary: "Alice" },
      { primary: "Cara" },
    ])
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "Bob"],
      ["2", "Alice"],
      ["3", "Cara"],
    ])
  })

  it("accepts a comma-separated line and ignores blank lines", () => {
    const result = computeWith(definition, { items: " A, B , C \n\n" }, { random: () => 0 })
    expect(result.primaryText).toBe("B")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Entered", value: "3" })

    const lines = computeWith(definition, { items: "A\n\n B \nC\n" }, { random: () => 0 })
    expect(lines.primaryText).toBe("B")
  })

  it("can show the full order for a partial draw", () => {
    const result = computeWith(definition, { count: 2, showOrder: true }, { random: () => 0.5 })

    expect(result.primaryText).toBe("Bob\nAlice")
    expect(tableOf(result.blocks).rows).toEqual([
      ["1", "Bob"],
      ["2", "Alice"],
      ["3", "Cara"],
    ])
  })

  it("returns a notice for no entries, too many winners or a fractional count", () => {
    expect(computeWith(definition, { items: "  \n " }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Add some entries.",
    })
    expect(computeWith(definition, { items: "Alice\nBob", count: 3 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Too many winners.",
      body: "Pick at most 2 winners.",
    })
    expect(computeWith(definition, { count: 1.5 }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Check the winners.",
    })
  })

  it("maps every legacy option and its fallbacks", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("random-picker has no legacyOptions")

    expect(legacyOptions({}, "random-picker")).toEqual({
      items: "Alice\nBob\nCara",
      count: 1,
      showOrder: false,
    })
    expect(
      legacyOptions({ items: "A\nB", count: "2", showOrder: "true" }, "random-picker"),
    ).toEqual({ items: "A\nB", count: 2, showOrder: true })
    expect(legacyOptions({ items: " ", count: "0", showOrder: "off" }, "random-picker")).toEqual({
      items: " ",
      count: 1,
      showOrder: false,
    })
    expect(legacyOptions({ count: "many", showOrder: "on" }, "random-picker")).toEqual({
      items: "Alice\nBob\nCara",
      count: 1,
      showOrder: true,
    })
  })

  it("ships the contract preset with complete copy and a nondeterministic text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "random-picker",
      name: "Random Picker",
      category: "utilities",
      featured: true,
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.fields.items).toMatchObject({
      type: "text",
      default: "Alice\nBob\nCara",
      multiline: true,
      primary: true,
    })
    expect(meta.fields.count).toMatchObject({ type: "number", default: 1, min: 1 })
    expect(meta.fields.showOrder).toMatchObject({ type: "toggle", default: false })
  })
})
