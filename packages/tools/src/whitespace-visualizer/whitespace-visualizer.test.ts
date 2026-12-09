import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { visualizeWhitespace } from "./visualize.ts"

const ALL = {
  showSpaces: true,
  showTabs: true,
  showLineEndings: true,
  highlightTrailing: true,
}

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

describe("whitespace-visualizer", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    const code = codeOf(result.blocks)
    expect(code.code).toContain("·")
    expect(code.code).toContain("→")
    expect(code.code).toContain("␠")
    expect(code.code).toContain("␊")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Lines", value: "3" })
  })

  it("marks spaces, tabs, line endings and non-breaking spaces", () => {
    expect(visualizeWhitespace("a b", ALL).text).toBe("a·b")
    expect(visualizeWhitespace("a\tb", ALL).text).toBe("a→b")
    expect(visualizeWhitespace("a\nb", ALL).text).toBe("a␊\nb")
    expect(visualizeWhitespace("a\r\nb", ALL).text).toBe("a␍␊\nb")
    expect(visualizeWhitespace("a\u00a0b", ALL).text).toBe("a⍽b")
    expect(visualizeWhitespace("a\n", ALL).text).toBe("a␊")
    expect(visualizeWhitespace("\n", ALL).text).toBe("␊")
  })

  it("marks only trailing whitespace when asked", () => {
    expect(visualizeWhitespace("a b ", ALL).text).toBe("a·b␠")
    expect(visualizeWhitespace("a\tb\t", ALL).text).toBe("a→b⇥")
    const stats = visualizeWhitespace("a \n b\t\nc", ALL).stats
    expect(stats.trailingLines).toBe(2)
    expect(stats.spaces).toBe(2)
    expect(stats.tabs).toBe(1)
    expect(stats.lines).toBe(3)
  })

  it("honours every toggle", () => {
    expect(visualizeWhitespace("a b", { ...ALL, showSpaces: false }).text).toBe("a b")
    expect(visualizeWhitespace("a\tb", { ...ALL, showTabs: false }).text).toBe("a\tb")
    expect(visualizeWhitespace("a\nb", { ...ALL, showLineEndings: false }).text).toBe("a\nb")
    expect(visualizeWhitespace("a b ", { ...ALL, highlightTrailing: false }).text).toBe("a·b·")
  })

  it("returns an info notice for empty input", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Paste text to inspect.",
    })
  })

  it("ships the visualizer preset with complete copy and the CSV duplicate dropped", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "whitespace-visualizer",
      name: "Whitespace Visualizer",
      category: "developer",
    })
    expect("alsoIn" in preset).toBe(false)
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
  })
})
