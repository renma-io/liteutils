import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const SENTENCES: ReadonlyArray<string> = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
  "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Cras mattis consectetur purus sit amet fermentum.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Maecenas faucibus mollis interdum.",
  "Vestibulum id ligula porta felis euismod semper.",
]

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

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "notice")
  if (block?.kind !== "notice") throw new Error("the result has no notice block")
  return block as NoticeBlock
}

const expectedDefault = [
  [SENTENCES[0], SENTENCES[2], SENTENCES[3], SENTENCES[4]].join(" "),
  [SENTENCES[5], SENTENCES[6], SENTENCES[7], SENTENCES[8]].join(" "),
  [SENTENCES[9], SENTENCES[1], SENTENCES[2], SENTENCES[3]].join(" "),
].join("\n\n")

describe("lorem-ipsum", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(expectedDefault)
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "text",
      fileName: "placeholder.txt",
      code: expectedDefault,
    })
    expect(statsOf(result.blocks).items.slice(0, 2)).toEqual([
      { label: "Paragraphs", value: "3" },
      { label: "Sentences", value: "12" },
    ])
    expect(Number(statsOf(result.blocks).items[2]?.value)).toBeGreaterThan(0)
    expect(noticeOf(result.blocks)).toMatchObject({ kind: "notice", tone: "info" })
  })

  it("returns the first classic sentence for one paragraph and one sentence", () => {
    const result = computeWith(definition, { paragraphs: 1, sentencesPerParagraph: 1 })
    expect(result.primaryText).toBe(SENTENCES[0])
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Paragraphs", value: "1" },
      { label: "Sentences", value: "1" },
      { label: "Words", value: "8" },
    ])
  })

  it("cycles the filler list across paragraph boundaries", () => {
    const result = computeWith(definition, { paragraphs: 2, sentencesPerParagraph: 1 })
    expect(result.primaryText).toBe([SENTENCES[0], SENTENCES[2]].join("\n\n"))
  })

  it("is deterministic for identical settings", () => {
    const first = computeWith(definition, { paragraphs: 4, sentencesPerParagraph: 3 })
    const second = computeWith(definition, { paragraphs: 4, sentencesPerParagraph: 3 })
    expect(second.primaryText).toBe(first.primaryText)
  })

  it("clamps the paragraph and sentence counts from legacy options", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("lorem-ipsum has no legacyOptions")
    const minimum = computeWith(
      definition,
      legacyOptions({ paragraphs: "0", sentencesPerParagraph: "0" }, "lorem-ipsum"),
    )
    expect(minimum.primaryText).toBe(SENTENCES[0])
    const maximum = computeWith(
      definition,
      legacyOptions({ paragraphs: "5000", sentencesPerParagraph: "500" }, "lorem-ipsum"),
    )
    expect(maximum.primaryText?.split("\n\n")).toHaveLength(50)
    expect(statsOf(maximum.blocks).items.slice(0, 2)).toEqual([
      { label: "Paragraphs", value: "50" },
      { label: "Sentences", value: "1000" },
    ])
    expect(Number(statsOf(maximum.blocks).items[2]?.value)).toBeGreaterThan(5000)
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("lorem-ipsum has no legacyOptions")
    expect(legacyOptions({}, "lorem-ipsum")).toEqual({
      paragraphs: 3,
      sentencesPerParagraph: 4,
    })
    expect(legacyOptions({ paragraphs: "2.9", sentencesPerParagraph: "6" }, "lorem-ipsum")).toEqual(
      { paragraphs: 2, sentencesPerParagraph: 6 },
    )
    expect(legacyOptions({ paragraphs: "0", sentencesPerParagraph: "99" }, "lorem-ipsum")).toEqual({
      paragraphs: 1,
      sentencesPerParagraph: 20,
    })
    expect(
      legacyOptions({ paragraphs: "many", sentencesPerParagraph: "few" }, "lorem-ipsum"),
    ).toEqual({ paragraphs: 3, sentencesPerParagraph: 4 })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "lorem-ipsum",
      name: "Lorem Ipsum",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta).not.toHaveProperty("nondeterministic")
    expect(meta.fields.paragraphs).toMatchObject({ type: "number", default: 3, min: 1, max: 50 })
    expect(meta.fields.sentencesPerParagraph).toMatchObject({
      type: "number",
      default: 4,
      min: 1,
      max: 20,
    })
  })
})
