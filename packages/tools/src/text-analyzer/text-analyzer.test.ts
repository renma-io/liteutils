import { describe, expect, it } from "vitest"
import { decodeValues, type Preset, type ValuesOf } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { analysisReceipt, analyzeText, headlineFor, wordTotal } from "./stats.ts"

type TextValues = ValuesOf<typeof meta.fields>
type PresetExtras = {
  readonly defaults?: Partial<TextValues>
  readonly locked?: Partial<TextValues>
}

const INVENTORY: ReadonlyArray<
  readonly [
    slug: string,
    name: string,
    locked: Partial<TextValues> | undefined,
    defaults: Partial<TextValues> | undefined,
  ]
> = [
  ["character-counter", "Character Counter", { focus: "characters" }, undefined],
  ["line-counter", "Line Counter", undefined, { focus: "lines" }],
  ["paragraph-counter", "Paragraph Counter", undefined, { focus: "paragraphs" }],
  ["sentence-counter", "Sentence Counter", undefined, { focus: "sentences" }],
  ["text-analyzer", "Text Analyzer", undefined, undefined],
  ["word-counter", "Word Count Checker", { focus: "words" }, undefined],
]

const extrasOf = (preset: Preset<TextValues>): PresetExtras => {
  const extras: { defaults?: Partial<TextValues>; locked?: Partial<TextValues> } = {}
  if ("defaults" in preset) extras.defaults = preset.defaults
  if ("locked" in preset) extras.locked = preset.locked
  return extras
}

const presetOf = (slug: string): Preset<TextValues> => {
  const preset = meta.presets.find((candidate) => candidate.slug === slug)
  if (preset === undefined) throw new Error(`Missing preset ${slug}`)
  return preset
}

const firstBlock = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks[0]
  if (block === undefined) throw new Error("the result has no blocks")
  return block
}

describe("text-analyzer metadata", () => {
  it("declares a deterministic split-text compute page over text and markdown", () => {
    expect(meta.id).toBe("text-analyzer")
    expect(meta.kind).toBe("compute")
    expect(meta.layout).toBe("split-text")
    expect(meta.icon).toBe("type")
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(definition.meta).toBe(meta)
    expect(definition.compute).toBeTypeOf("function")
  })

  it("declares the shared text, reading speed and focus fields", () => {
    expect(Object.keys(meta.fields)).toEqual(["text", "wpm", "focus"])
    expect(meta.fields.text).toMatchObject({
      type: "text",
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
    })
    expect(meta.fields.wpm).toMatchObject({
      type: "number",
      default: 200,
      min: 50,
      max: 1000,
      step: 10,
      unit: "wpm",
    })
    expect(meta.fields.focus).toMatchObject({
      type: "choice",
      default: "all",
      control: "select",
      options: [
        { value: "all", label: "All counts" },
        { value: "characters", label: "Characters" },
        { value: "words", label: "Words" },
        { value: "sentences", label: "Sentences" },
        { value: "paragraphs", label: "Paragraphs" },
        { value: "lines", label: "Lines" },
      ],
    })
  })

  it("ships exactly the six inventory slugs, names, categories and alsoIn values", () => {
    expect(meta.presets).toHaveLength(6)
    expect(meta.presets.map((preset) => preset.slug)).toEqual(INVENTORY.map(([slug]) => slug))
    for (const [slug, name] of INVENTORY) {
      const preset = presetOf(slug)
      expect(preset.name).toBe(name)
      expect(preset.category).toBe("text")
      expect(preset.alsoIn ?? []).toEqual([])
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    }
  })

  it("locks only the two inventory focus presets and starts the others on their focus", () => {
    for (const [slug, , locked, defaults] of INVENTORY) {
      const extras = extrasOf(presetOf(slug))
      expect("locked" in extras ? extras.locked : undefined).toEqual(locked)
      expect("defaults" in extras ? extras.defaults : undefined).toEqual(defaults)
    }
  })

  it("keeps the new word page distinct from the existing Word Counter name", () => {
    expect(presetOf("word-counter").name).toBe("Word Count Checker")
    expect(meta.presets.some((preset) => preset.name === "Word Counter")).toBe(false)
  })
})

describe("text-analyzer statistics", () => {
  it("counts characters, words, lines, sentences and paragraphs in one pass", () => {
    const stats = analyzeText("Hello world", 200)
    expect(stats).toEqual({
      words: 2,
      characters: 11,
      charactersWithoutSpaces: 10,
      sentences: 1,
      paragraphs: 1,
      readingTime: "1 sec",
      lines: 1,
      nonEmptyLines: 1,
    })
    expect(analysisReceipt(stats, 200)).toBe(
      [
        "Characters: 11",
        "Characters (without spaces): 10",
        "Words: 2",
        "Lines: 1 (1 non-empty)",
        "Sentences: 1",
        "Paragraphs: 1",
        "Reading time: 1 sec at 200 wpm",
      ].join("\n"),
    )
  })

  it("counts grapheme clusters once, including composed emoji", () => {
    const stats = analyzeText("👨‍👩‍👧‍👦👍🏽é", 200)
    expect(stats.characters).toBe(3)
    expect(stats.charactersWithoutSpaces).toBe(3)
    expect(analyzeText("👨‍👩‍👧‍👦 👍🏽 é", 200).characters).toBe(5)
    expect(analyzeText("👨‍👩‍👧‍👦 👍🏽 é", 200).charactersWithoutSpaces).toBe(3)
  })

  it("uses editor line semantics and counts blank lines separately", () => {
    expect(analyzeText("", 200).lines).toBe(0)
    expect(analyzeText("a\n", 200)).toMatchObject({ lines: 1, nonEmptyLines: 1 })
    expect(analyzeText("a\n\n", 200)).toMatchObject({ lines: 2, nonEmptyLines: 1 })
    expect(analyzeText("a\n\nb", 200)).toMatchObject({ lines: 3, nonEmptyLines: 2 })
    expect(analyzeText("a\r\nb\r\n", 200)).toMatchObject({ lines: 2, nonEmptyLines: 2 })
    expect(analyzeText("  \n\t\n", 200)).toMatchObject({ lines: 2, nonEmptyLines: 0 })
  })

  it("counts blank-line paragraphs and terminal punctuation like the shared stats", () => {
    const stats = analyzeText("One. Two.\n\nThree.\n\n\nFour.", 200)
    expect(stats.paragraphs).toBe(3)
    expect(stats.sentences).toBe(4)
    expect(stats.lines).toBe(6)
    expect(stats.nonEmptyLines).toBe(3)
    expect(wordTotal("don’t well-known 2026")).toBe(3)
  })

  it("uses the focus for the headline without changing the full receipt", () => {
    const stats = analyzeText("Hello world", 200)
    expect(headlineFor(stats, "characters")).toMatchObject({
      label: "Characters",
      value: "11",
    })
    expect(headlineFor(stats, "words")).toMatchObject({ label: "Words", value: "2" })
    expect(headlineFor(stats, "lines")).toMatchObject({ label: "Lines", value: "1" })
    expect(headlineFor(stats, "paragraphs")).toMatchObject({ label: "Paragraphs", value: "1" })
    expect(headlineFor(stats, "sentences")).toMatchObject({ label: "Sentences", value: "1" })
    expect(headlineFor(stats, "all")).toMatchObject({ label: "Words", value: "2" })
  })
})

describe("text-analyzer compute", () => {
  it("runs every preset from its defaults without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(6)
    const labels = ["Characters", "Lines", "Paragraphs", "Sentences", "Words", "Words"]
    const files = [
      "characters-count.txt",
      "lines-count.txt",
      "paragraphs-count.txt",
      "sentences-count.txt",
      "text-analysis.txt",
      "words-count.txt",
    ]
    for (const [index, result] of results.entries()) {
      expect(result.blocks[0]).toMatchObject({ kind: "metric", label: labels[index] })
      expect(result.primaryText).toContain("Reading time:")
      expect(result.blocks.at(-1)).toMatchObject({ kind: "code", fileName: files[index] })
    }
  })

  it("updates the metric and keeps all seven rows when the focus changes", () => {
    const result = computeWith(definition, { text: "Hello world", focus: "characters" })
    expect(firstBlock(result)).toMatchObject({
      kind: "metric",
      label: "Characters",
      value: "11",
      caption: "10 without spaces · 2 words",
    })
    expect(result.blocks[1]).toMatchObject({
      kind: "stats",
      items: [
        { label: "Characters", value: "11" },
        { label: "Without spaces", value: "10" },
        { label: "Words", value: "2" },
        { label: "Lines", value: "1 (1 non-empty)" },
        { label: "Sentences", value: "1" },
        { label: "Paragraphs", value: "1" },
        { label: "Reading time", value: "1 sec at 200 wpm" },
      ],
    })
    expect(result.blocks.at(-1)).toMatchObject({
      kind: "code",
      fileName: "characters-count.txt",
    })
  })

  it("returns a notice for empty text instead of a zero metric", () => {
    const result = computeWith(definition, { text: "" })
    expect(firstBlock(result)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste text to analyze.",
    })
  })

  it("honours an adjusted reading speed in both the metric caption and the receipt", () => {
    const result = computeWith(definition, {
      text: "Hello world",
      wpm: 100,
      focus: "words",
    })
    expect(firstBlock(result)).toMatchObject({
      kind: "metric",
      label: "Words",
      value: "2",
      caption: "11 characters · 1 sec read",
    })
    expect(result.primaryText).toContain("Reading time: 1 sec at 100 wpm")
  })

  it("reports an out-of-range reading speed instead of accepting it", () => {
    const decoded = decodeValues(meta.fields, { wpm: 10 })
    expect(decoded.issues[0]).toMatchObject({ field: "wpm" })
    expect(decoded.values.wpm).toBe(10)
  })
})
