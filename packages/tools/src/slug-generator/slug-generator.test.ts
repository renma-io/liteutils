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

describe("slug-generator", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe("creme-brulee-at-cafe-2026")
    expect(codeOf(result.blocks)).toMatchObject({
      language: "text",
      code: "creme-brulee-at-cafe-2026",
      fileName: "slug.txt",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Words", value: "5" },
      { label: "Characters", value: "25" },
      { label: "Separator", value: "Hyphen" },
    ])
  })

  it("folds accents and turns an ampersand into and", () => {
    expect(computeWith(definition, { text: "Café & Bar" }).primaryText).toBe("cafe-and-bar")
    expect(computeWith(definition, { text: "Straße Œuvre Þing" }).primaryText).toBe(
      "strasse-oeuvre-thing",
    )
  })

  it("removes apostrophes and collapses punctuation", () => {
    expect(computeWith(definition, { text: "Ada's — notes!!" }).primaryText).toBe("adas-notes")
    expect(computeWith(definition, { text: "  Hello,   World  " }).primaryText).toBe("hello-world")
  })

  it("uses the underscore separator", () => {
    const result = computeWith(definition, { text: "Hello, World!", separator: "_" })
    expect(result.primaryText).toBe("hello_world")
    expect(statsOf(result.blocks).items[2]).toEqual({
      label: "Separator",
      value: "Underscore",
    })
  })

  it("asks for a phrase when nothing usable remains", () => {
    for (const text of ["", "!!!", "  "]) {
      expect(computeWith(definition, { text }).blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Add a title or phrase to make a slug.",
      })
    }
  })

  it("maps the old separator option and its fallback", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("slug-generator has no legacyOptions")

    expect(legacyOptions({}, "slug-generator")).toEqual({ separator: "-" })
    expect(legacyOptions({ separator: "_" }, "slug-generator")).toEqual({ separator: "_" })
    expect(legacyOptions({ separator: "~" }, "slug-generator")).toEqual({ separator: "-" })
  })

  it("ships the contract preset with complete copy and a chainable text output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "slug-generator",
      name: "Slug Generator",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.separator).toMatchObject({ type: "choice", default: "-" })
  })
})
