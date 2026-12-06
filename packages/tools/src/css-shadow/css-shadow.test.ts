import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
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

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock => {
  const block = blocks[0]
  if (block?.kind !== "notice") throw new Error("the first block is not a notice block")
  return block as NoticeBlock
}

describe("css-shadow", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(
      [
        "2 layers",
        "",
        "CSS",
        "box-shadow: 0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18);",
        "",
        "Preview",
        ".shadow-preview {",
        "  width: 180px;",
        "  height: 120px;",
        "  border-radius: 16px;",
        "  background: #F4F0E8;",
        "  box-shadow: 0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18);",
        "}",
      ].join("\n"),
    )
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "css",
      fileName: "shadow.css",
      code: "box-shadow: 0 2px 0 #111, 0 8px 24px rgba(0,0,0,.18);",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Layers", value: "2" },
      { label: "Inset", value: "No" },
    ])
  })

  it("adds inset to every layer that does not already have it", () => {
    const result = computeWith(definition, {
      text: "0 1px 2px #000, inset 0 2px 4px #fff",
      inset: true,
    })
    expect(codeOf(result.blocks).code).toBe(
      "box-shadow: inset 0 1px 2px #000, inset 0 2px 4px #fff;",
    )
    expect(result.primaryText).toContain("2 layers · inset")
  })

  it("keeps none unchanged when inset is on", () => {
    const result = computeWith(definition, { text: "none", inset: true })
    expect(codeOf(result.blocks).code).toBe("box-shadow: none;")
  })

  it("accepts newlines, semicolons and collapsed whitespace", () => {
    const result = computeWith(definition, {
      text: "  0  1px  2px   #111 ;\n0 3px 6px rgba(0, 0, 0, 0.2)\n",
    })
    expect(codeOf(result.blocks).code).toBe(
      "box-shadow: 0 1px 2px #111, 0 3px 6px rgba(0, 0, 0, 0.2);",
    )
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Layers", value: "2" })
  })

  it("rejects an empty layer list with a readable notice", () => {
    const result = computeWith(definition, { text: "  \n ; , " })
    expect(result.primaryText).toBeUndefined()
    expect(noticeOf(result.blocks)).toMatchObject({ kind: "notice", tone: "error" })
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("css-shadow has no legacyOptions")
    expect(legacyOptions({}, "css-shadow")).toEqual({ inset: false })
    expect(legacyOptions({ inset: "true" }, "css-shadow")).toEqual({ inset: true })
    expect(legacyOptions({ inset: "off" }, "css-shadow")).toEqual({ inset: false })
  })

  it("ships the contract preset with complete copy and a chainable CSS output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "css-shadow",
      name: "Shadow Generator",
      category: "design",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("css")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
    expect(meta.fields.inset).toMatchObject({ type: "toggle", default: false })
  })
})
