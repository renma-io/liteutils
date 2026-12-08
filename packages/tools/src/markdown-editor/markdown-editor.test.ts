import { describe, expect, it } from "vitest"
import type { CodeBlock, HtmlBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const htmlOf = (blocks: ReadonlyArray<{ readonly kind: string }>): HtmlBlock => {
  const block = blocks.find((candidate) => candidate.kind === "html")
  if (block?.kind !== "html") throw new Error("the result has no html block")
  return block as HtmlBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("markdown-editor", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")
    expect(result.primaryText?.startsWith("# Field Notes")).toBe(true)
    expect(result.primaryText?.endsWith("\n")).toBe(true)
    expect(codeOf(result.blocks).language).toBe("markdown")
    expect(htmlOf(result.blocks).html).toContain("<h1>Field Notes</h1>")
    expect(htmlOf(result.blocks).html).toContain("<strong>small</strong>")
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Headings", value: "1" })
    expect(statsOf(result.blocks).items).toContainEqual({ label: "Links", value: "1" })
  })

  it("ships the inventory preset with complete copy and a markdown output", () => {
    expect(meta.kind).toBe("compute")
    expect(meta.output).toBe("markdown")
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["markdown-editor", "Markdown Editor", "text"],
    ])
    const preset = meta.presets[0]
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)
  })

  it("converts line endings for the copied source but keeps the preview normalised", () => {
    const result = computeWith(definition, {
      text: "# One\n\nBody\n",
      lineEnding: "crlf",
    })
    expect(result.primaryText).toBe("# One\r\n\r\nBody\r\n")
    expect(htmlOf(result.blocks).html).toBe("<h1>One</h1>\n<p>Body</p>")
  })

  it("normalises existing CRLF and removes repeated final newlines", () => {
    const result = computeWith(definition, { text: "# One\r\n\r\nBody\r\n\r\n\r\n" })
    expect(result.primaryText).toBe("# One\n\nBody\n")
  })

  it("can omit the final newline", () => {
    const result = computeWith(definition, { text: "Body\n\n", finalNewline: false })
    expect(result.primaryText).toBe("Body")
  })

  it("escapes raw HTML in the preview", () => {
    const result = computeWith(definition, { text: "<script>alert(1)</script>\n\n**ok**" })
    const html = htmlOf(result.blocks).html
    expect(html).not.toContain("<script>")
    expect(html).toContain("&lt;script&gt;")
    expect(html).toContain("<strong>ok</strong>")
  })

  it("handles empty text", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.primaryText).toBe("")
    expect(codeOf(result.blocks).code).toBe("")
    expect(htmlOf(result.blocks).html).toBe("")
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Lines", value: "0" })
  })
})
