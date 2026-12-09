import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { splitThread } from "./split.ts"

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

const options = (overrides: Partial<Parameters<typeof splitThread>[1]> = {}) => ({
  limit: 20,
  numbering: "none" as const,
  breakWords: false,
  ...overrides,
})

describe("thread-splitter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    const code = codeOf(result.blocks).code
    expect(code.split("\n\n").length).toBeGreaterThan(1)
    expect(code.split("\n\n")[0]).toMatch(/ 1\/\d+$/u)
    expect(statsOf(result.blocks).items[4]).toEqual({ label: "Over the limit", value: "0" })
  })

  it("packs words under the limit without cutting them", () => {
    const result = splitThread("one two three four", options({ limit: 10 }))
    expect(result.posts).toEqual(["one two", "three four"])
    expect(result.words).toBe(4)
    expect(result.longest).toBe(10)
  })

  it("adds fraction or dot numbering after reserving its room", () => {
    const fraction = splitThread(
      "alpha beta gamma delta",
      options({ limit: 20, numbering: "fraction" }),
    )
    expect(fraction.posts).toEqual(["alpha 1/4", "beta 2/4", "gamma 3/4", "delta 4/4"])
    expect(fraction.longest).toBe(9)
    const dot = splitThread("alpha beta", options({ limit: 20, numbering: "dot" }))
    expect(dot.posts).toEqual(["1. alpha", "2. beta"])
  })

  it("breaks a long word only when asked", () => {
    const kept = splitThread("abcdefghijklmno", options({ limit: 10 }))
    expect(kept.posts).toEqual(["abcdefghijklmno"])
    expect(kept.longest).toBe(15)
    const broken = splitThread(
      "abcdefghijklmno",
      options({ limit: 5, numbering: "none", breakWords: true }),
    )
    expect(broken.posts).toEqual(["abcde", "fghij", "klmno"])
    expect(broken.longest).toBe(5)
  })

  it("handles empty input and rejects a zero limit", () => {
    expect(splitThread("  \n ", options())).toEqual({ posts: [], words: 0, longest: 0 })
    expect(() => splitThread("text", options({ limit: 0 }))).toThrow(/at least one/u)
    const result = computeWith(definition, { text: " " })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "info",
      title: "Paste the thread first.",
    })
  })

  it("ships the social preset with complete copy and chainable text", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "thread-splitter",
      name: "Thread Splitter",
      category: "social",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.fields.limit).toMatchObject({ type: "number", default: 280 })
  })
})
