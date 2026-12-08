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

describe("line-tools", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    expect(results[0]?.primaryText).toBe("1. pear\n2. apple\n3. banana\n4. cherry")
    expect(results[1]?.primaryText).toBe("cherry\nbanana\napple\npear")
  })

  it("ships two locked presets with complete copy", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.locked])).toEqual([
      ["line-numbers", "Line Numbers", { mode: "number" }],
      ["reverse-lines", "Reverse Lines", { mode: "reverse" }],
    ])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo).toHaveLength(3)
    }
  })

  it("numbers from a chosen start and pads to the last number's width", () => {
    const result = computeWith(definition, {
      text: "one\ntwo\nthree",
      mode: "number",
      start: 9,
    })
    expect(result.primaryText).toBe("09. one\n10. two\n11. three")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "First number", value: "9" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Last number", value: "11" })
    const unpadded = computeWith(definition, {
      text: "one\ntwo\nthree",
      mode: "number",
      start: 9,
      pad: false,
    })
    expect(unpadded.primaryText).toBe("9. one\n10. two\n11. three")
  })

  it("supports each separator and keeps blank lines numbered", () => {
    expect(
      computeWith(definition, { text: "a\n\nb", mode: "number", format: "colon" }).primaryText,
    ).toBe("1: a\n2: \n3: b")
    expect(
      computeWith(definition, { text: "a", mode: "number", format: "paren" }).primaryText,
    ).toBe("1) a")
    expect(computeWith(definition, { text: "a", mode: "number", format: "tab" }).primaryText).toBe(
      "1\ta",
    )
  })

  it("reverses whole lines and keeps a final newline", () => {
    const result = computeWith(definition, { text: "alpha\nbeta\ngamma\n", mode: "reverse" })
    expect(result.primaryText).toBe("gamma\nbeta\nalpha\n")
    expect(statsOf(result.blocks).items).toContainEqual({
      label: "Final newline",
      value: "Kept",
    })
  })

  it("normalises CRLF before changing the order", () => {
    const result = computeWith(definition, { text: "alpha\r\nbeta\r\n", mode: "reverse" })
    expect(result.primaryText).toBe("beta\nalpha\n")
    expect(codeOf(result.blocks).code).toBe("beta\nalpha\n")
  })

  it("handles empty text in both modes", () => {
    for (const mode of ["number", "reverse"] as const) {
      const result = computeWith(definition, { text: "", mode })
      expect(result.primaryText).toBe("")
      expect(codeOf(result.blocks).code).toBe("")
      expect(statsOf(result.blocks).items[0]).toEqual({ label: "Lines", value: "0" })
    }
  })
})
