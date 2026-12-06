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

describe("markdown-to-html", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    const html = codeOf(result.blocks).code
    expect(result.primaryText).toBe(html)
    expect(html.startsWith('<!doctype html>\n<html lang="en">')).toBe(true)
    expect(html).toContain('<meta charset="utf-8" />')
    expect(html).toContain("<title>Field Notes</title>")
    expect(html).toContain("<main>\n<h1>Field Notes</h1>")
    expect(html).toContain("<strong>small</strong>")
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">safe link</a>',
    )
    expect(html).toContain("<table>")
    expect(html).toContain('<pre><code class="language-js">const local = true</code></pre>')
    expect(html.endsWith("</main>\n</body>\n</html>")).toBe(true)
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "html",
      fileName: "document.html",
    })
    expect(statsOf(result.blocks).items[0]).toEqual({ label: "Title", value: "Field Notes" })
    expect(Number(statsOf(result.blocks).items[2]?.value)).toBeGreaterThan(500)
  })

  it("escapes the title and the body", () => {
    const result = computeWith(definition, {
      text: "<script>alert(1)</script>",
      title: '<script>"&"',
    })
    const html = codeOf(result.blocks).code
    expect(html).toContain("<title>&lt;script&gt;&quot;&amp;&quot;</title>")
    expect(html).toContain("<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>")
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("javascript:")
  })

  it("falls back to the legacy document title when the title is blank", () => {
    const result = computeWith(definition, { text: "# One", title: "   " })
    expect(codeOf(result.blocks).code).toContain("<title>Markdown document</title>")
    expect(statsOf(result.blocks).items[0]).toEqual({
      label: "Title",
      value: "Markdown document",
    })
  })

  it("handles empty Markdown with the complete document shell", () => {
    const result = computeWith(definition, { text: "", title: "Blank" })
    const html = codeOf(result.blocks).code
    expect(html).toContain("<title>Blank</title>")
    expect(html).toContain("<main>\n\n</main>")
    expect(html.endsWith("</html>")).toBe(true)
  })

  it("normalises CRLF in the Markdown body", () => {
    const result = computeWith(definition, { text: "# One\r\n\r\nbody", title: "One" })
    expect(codeOf(result.blocks).code).toContain("<main>\n<h1>One</h1>\n<p>body</p>\n</main>")
  })

  it("maps every legacy option and its old defaults", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("markdown-to-html has no legacyOptions")
    expect(legacyOptions({}, "markdown-to-html")).toEqual({ title: "Field Notes" })
    expect(legacyOptions({ title: "Notes" }, "markdown-to-html")).toEqual({ title: "Notes" })
    expect(legacyOptions({ title: "" }, "markdown-to-html")).toEqual({ title: "" })
  })

  it("ships the contract preset with complete copy and a chainable HTML output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "markdown-to-html",
      name: "Markdown to HTML",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("html")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.title).toMatchObject({ type: "text", default: "Field Notes" })
  })
})
