import { describe, expect, it } from "vitest"
import type { MetricBlock, NoticeBlock, TableBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const first = <T extends { readonly kind: string }>(
  blocks: ReadonlyArray<{ readonly kind: string }>,
  kind: T["kind"],
): T => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as T
}

const noticeOf = (result: ReturnType<typeof computeWith>): NoticeBlock => {
  const block = result.blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice")
  return block
}

describe("text-repeats", () => {
  it("covers both inventory rows with their locked modes", () => {
    expect(meta.id).toBe("text-repeats")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["duplicate-word-finder", "Duplicate Word Finder", "text"],
      ["repeated-phrase-finder", "Repeated Phrase Finder", "text"],
    ])
    expect(meta.presets.map((preset) => preset.locked?.mode)).toEqual(["words", "phrases"])
    for (const preset of meta.presets) {
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("answers every preset from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    expect(first<MetricBlock>(results[0]?.blocks ?? [], "metric")).toMatchObject({
      label: "Repeated words",
      value: "4",
    })
    expect(results[1]?.primaryText).toBe(
      "The report is\t× 3\tfirst at 0\nreport is ready\t× 2\tfirst at 4",
    )
    expect(first<MetricBlock>(results[1]?.blocks ?? [], "metric")).toMatchObject({
      label: "Repeated phrases",
      value: "2",
    })
  })

  it("counts repeated words with their first position and doubled pairs", () => {
    const result = computeWith(definition, {
      mode: "words",
      text: "The the THE cat sat on the mat.",
    })
    expect(first<MetricBlock>(result.blocks, "metric").value).toBe("1")
    const table = first<TableBlock>(result.blocks, "table")
    expect(table.rows[0]).toEqual(["The", "4", "0", "2"])
  })

  it("respects case sensitivity and the minimum count", () => {
    const insensitive = computeWith(definition, {
      mode: "words",
      text: "The the",
      ignoreCase: true,
    })
    expect(first<MetricBlock>(insensitive.blocks, "metric").value).toBe("1")
    const sensitive = computeWith(definition, { mode: "words", text: "The the", ignoreCase: false })
    expect(first<MetricBlock>(sensitive.blocks, "metric").value).toBe("0")
    const high = computeWith(definition, {
      mode: "words",
      text: "the the the the",
      minCount: 5,
    })
    expect(first<MetricBlock>(high.blocks, "metric").value).toBe("0")
  })

  it("finds overlapping repeated phrases of the chosen length", () => {
    const result = computeWith(definition, {
      mode: "phrases",
      text: "alpha beta alpha beta alpha beta",
      phraseLength: 2,
    })
    expect(result.primaryText).toBe("alpha beta\t× 3\tfirst at 0\nbeta alpha\t× 2\tfirst at 6")
    expect(first<TableBlock>(result.blocks, "table").rows[0]).toEqual(["alpha beta", "3", "0", "2"])
  })

  it("returns an empty notice for blank text and an info notice when nothing repeats", () => {
    expect(noticeOf(computeWith(definition, { mode: "words", text: "   " })).title).toBe(
      "Add text to check.",
    )
    const none = computeWith(definition, { mode: "words", text: "alpha beta gamma" })
    expect(first<MetricBlock>(none.blocks, "metric").value).toBe("0")
    expect(none.blocks.some((block) => block.kind === "notice")).toBe(true)
  })

  it("maps the legacy options with mode-aware defaults", () => {
    const legacy = meta.legacyOptions
    if (legacy === undefined) throw new Error("text-repeats has no legacyOptions")
    expect(legacy({}, "repeated-phrase-finder")).toMatchObject({
      mode: "phrases",
      phraseLength: 3,
      minCount: 2,
      ignoreCase: true,
    })
    expect(
      legacy(
        { mode: "words", phraseLength: "9", minCount: "1", ignoreCase: "off" },
        "duplicate-word-finder",
      ),
    ).toMatchObject({ mode: "words", phraseLength: 8, minCount: 2, ignoreCase: false })
  })
})
