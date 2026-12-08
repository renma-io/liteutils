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

describe("shuffle-lines", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    expect(results[0]?.primaryText).toBe("alpha\ndelta\nbeta\nepsilon\ngamma")
    expect(codeOf(results[0]?.blocks ?? []).code).toBe("alpha\ndelta\nbeta\nepsilon\ngamma")
  })

  it("ships the inventory preset and declares a nondeterministic answer", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.nondeterministic).toBe(true)
    expect(meta.output).toBe("text")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["shuffle-lines", "Shuffle Lines", "text"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
    expect(preset?.defaults).toEqual({ keepBlankLines: true })
  })

  it("keeps blank lines pinned when asked", () => {
    const result = computeWith(
      definition,
      { text: "a\n\nb\nc", keepBlankLines: true },
      { random: () => 0.5 },
    )
    expect(result.primaryText).toBe("a\n\nc\nb")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Blank lines kept", value: "1" })
  })

  it("shuffles blank rows too when the toggle is off", () => {
    const result = computeWith(
      definition,
      { text: "a\n\nb", keepBlankLines: false },
      { random: () => 0.5 },
    )
    expect(result.primaryText).toBe("a\nb\n")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Blank lines kept", value: "0" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Shuffled lines", value: "3" })
  })

  it("preserves a final newline and normalises CRLF", () => {
    const result = computeWith(definition, { text: "a\r\nb\r\nc\r\n" }, { random: () => 0.5 })
    expect(result.primaryText?.endsWith("\n")).toBe(true)
    expect(result.primaryText).not.toContain("\r")
  })

  it("handles empty text", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.primaryText).toBe("")
    expect(codeOf(result.blocks).code).toBe("")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Lines", value: "0" })
  })

  it("draws a different order from a different random sequence", () => {
    const first = computeWith(definition, { text: "a\nb\nc\nd" }, { random: () => 0.1 })
    const second = computeWith(definition, { text: "a\nb\nc\nd" }, { random: () => 0.9 })
    expect(first.primaryText).not.toBe(second.primaryText)
  })
})
