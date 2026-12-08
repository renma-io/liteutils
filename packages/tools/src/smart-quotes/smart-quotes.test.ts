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

describe("smart-quotes", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    expect(results[0]?.primaryText).toBe('"Lemon tart" \u2014 Ada\'s favourite\u2026')
    expect(codeOf(results[0]?.blocks ?? []).code).toBe('"Lemon tart" \u2014 Ada\'s favourite\u2026')
  })

  it("ships the inventory preset with complete copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["smart-quotes", "Smart Quotes to Straight", "text"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
  })

  it("straightens every common quote and apostrophe", () => {
    const result = computeWith(definition, {
      text: "\u2018a\u2019 \u201Ab\u201B \u2032c\u2032 \u201Cd\u201D \u201Ee\u201F \u2033f\u2033",
    })
    expect(result.primaryText).toBe("'a' 'b' 'c' \"d\" \"e\" \"f\"")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Quotes replaced", value: "12" })
  })

  it("leaves dashes and ellipses alone by default", () => {
    const result = computeWith(definition, { text: "a \u2014 b\u2026" })
    expect(result.primaryText).toBe("a \u2014 b\u2026")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Dashes replaced", value: "0" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Ellipses replaced", value: "0" })
  })

  it("converts dashes and the ellipsis when asked", () => {
    const result = computeWith(definition, {
      text: "a \u2012 b \u2013 c \u2014 d \u2015 e \u2212 f\u2026",
      dashes: true,
      ellipsis: true,
    })
    expect(result.primaryText).toBe("a - b - c - d - e - f...")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Dashes replaced", value: "5" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Ellipses replaced", value: "1" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Characters changed", value: "6" })
  })

  it("handles empty text and text with no smart punctuation", () => {
    const empty = computeWith(definition, { text: "" })
    expect(empty.primaryText).toBe("")
    expect(codeOf(empty.blocks).code).toBe("")
    const plain = computeWith(definition, { text: "plain ascii" })
    expect(plain.primaryText).toBe("plain ascii")
    expect(statsOf(plain.blocks).items).toContainEqual({ label: "Characters changed", value: "0" })
  })
})
