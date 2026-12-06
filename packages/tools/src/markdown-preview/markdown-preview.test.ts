import { describe, expect, it } from "vitest"
import type { CodeBlock, HtmlBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"

const htmlOf = (blocks: ReadonlyArray<{ readonly kind: string }>): HtmlBlock => {
  const block = blocks[0]
  if (block?.kind !== "html") throw new Error("the first block is not an html block")
  return block as HtmlBlock
}

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks.find((candidate) => candidate.kind === "code")
  if (block?.kind !== "code") throw new Error("the result has no code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("markdown-preview", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(1)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    const html = htmlOf(result.blocks).html
    expect(result.primaryText).toBe(html)
    expect(html).toContain("<h1>Field Notes</h1>")
    expect(html).toContain("<strong>small</strong>")
    expect(html).toContain("<em>emphasis</em>")
    expect(html).toContain("<code>inline code</code>")
    expect(html).toContain(
      '<a href="https://example.com" target="_blank" rel="noopener noreferrer">safe link</a>',
    )
    expect(html).toContain("<ul>\n<li>Count words</li>\n<li>Sort lines</li>\n</ul>")
    expect(html).toContain("<blockquote>\n<p>Quiet work, kept on the desk.</p>\n</blockquote>")
    expect(html).toContain(
      "<table>\n<thead>\n<tr><th>Tool</th><th>Drawer</th></tr>\n</thead>\n<tbody>\n<tr><td>Word Tally</td><td>Words</td></tr>\n</tbody>\n</table>",
    )
    expect(html).toContain('<pre><code class="language-js">const local = true</code></pre>')
    expect(html).toContain("<hr />")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "18" },
      { label: "Headings", value: "1" },
      { label: "HTML characters", value: String(html.length) },
    ])
    expect(codeOf(result.blocks)).toMatchObject({
      kind: "code",
      language: "html",
      fileName: "preview.html",
      code: html,
    })
  })

  it("escapes raw HTML and drops unsafe link targets", () => {
    const result = computeWith(definition, {
      text: [
        "<script>alert(1)</script>",
        "",
        "[click](javascript:alert(1))",
        "",
        "<img src=x onerror=alert(1)>",
        "",
        "[safe](https://example.com/a?b=1&c=2) and [anchor](#notes)",
      ].join("\n"),
    })
    const html = htmlOf(result.blocks).html
    expect(html).not.toContain("<script>")
    expect(html).not.toContain("javascript:")
    expect(html).not.toContain("<img")
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;")
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt;")
    expect(html).toContain("click")
    expect(html).not.toContain('<a href="javascript')
    expect(html).toContain(
      '<a href="https://example.com/a?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">safe</a>',
    )
    expect(html).toContain('<a href="#notes">anchor</a>')
  })

  it("renders headings, emphasis, code, lists, quotes, tables and fences like the legacy renderer", () => {
    const result = computeWith(definition, {
      text: [
        "## A *small* title",
        "",
        "First line",
        "second line with `a * b` and **bold**",
        "",
        "1. one",
        "2. two",
        "",
        "> quoted **line**",
        "",
        "| Left | Centre | Right |",
        "| :--- | :----: | ----: |",
        "| a | b | c |",
        "",
        "~~~ts",
        "const answer = 42",
        "~~~",
      ].join("\n"),
    })
    const html = htmlOf(result.blocks).html
    expect(html).toContain("<h2>A <em>small</em> title</h2>")
    expect(html).toContain(
      "<p>First line\nsecond line with <code>a * b</code> and <strong>bold</strong></p>",
    )
    expect(html).toContain("<ol>\n<li>one</li>\n<li>two</li>\n</ol>")
    expect(html).toContain("<blockquote>\n<p>quoted <strong>line</strong></p>\n</blockquote>")
    expect(html).toContain('<th style="text-align: left">Left</th>')
    expect(html).toContain('<th style="text-align: center">Centre</th>')
    expect(html).toContain('<td style="text-align: right">c</td>')
    expect(html).toContain('<pre><code class="language-ts">const answer = 42</code></pre>')
  })

  it("handles an empty document without inventing blocks", () => {
    const result = computeWith(definition, { text: "" })
    expect(result.primaryText).toBe("")
    expect(htmlOf(result.blocks).html).toBe("")
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "0" },
      { label: "Headings", value: "0" },
      { label: "HTML characters", value: "0" },
    ])
  })

  it("normalises CRLF before rendering", () => {
    const result = computeWith(definition, { text: "# One\r\n\r\nbody" })
    expect(htmlOf(result.blocks).html).toBe("<h1>One</h1>\n<p>body</p>")
  })

  it("maps the legacy page with no options", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("markdown-preview has no legacyOptions")
    expect(legacyOptions({ text: "ignored" }, "markdown-preview")).toEqual({})
  })

  it("ships the contract preset with complete copy and a chainable HTML output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "markdown-preview",
      name: "Markdown Preview",
      category: "text",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("html")
    expect(meta.accepts).toEqual(["text", "markdown"])
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true, multiline: true })
  })
})
