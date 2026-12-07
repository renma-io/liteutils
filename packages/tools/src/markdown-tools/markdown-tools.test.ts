import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import {
  extractMarkdownLinks,
  formatMarkdown,
  htmlToMarkdown,
  markdownToc,
  slugifyHeading,
} from "./markdown.ts"

const textOf = (result: ReturnType<typeof computeWith>): string => result.primaryText ?? ""
const noticeOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  return block?.kind === "notice" ? block : undefined
}

describe("markdown-tools", () => {
  it("declares the exact inventory presets, categories and locks", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["html-to-markdown", "HTML to Markdown", "text"],
      ["markdown-formatter", "Markdown Formatter", "text"],
      ["markdown-link-extractor", "Markdown Link Extractor", "text"],
      ["markdown-toc", "Markdown TOC Generator", "text"],
    ])
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { mode: "html" },
      { mode: "format" },
      { mode: "links" },
      { mode: "toc" },
    ])
    for (const preset of meta.presets) {
      expect(preset.alsoIn).toEqual([])
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.output).toBe("markdown")
    expect(meta.accepts).toEqual(["markdown", "text"])
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    expect(textOf(results[0] ?? { blocks: [] })).toContain("# Field Notes")
    expect(textOf(results[1] ?? { blocks: [] })).toContain("# Field Notes")
    expect(textOf(results[2] ?? { blocks: [] })).toContain("https://example.com")
    expect(textOf(results[3] ?? { blocks: [] })).toContain("[Contents](#contents)")
  })

  it("converts the documented HTML subset and drops unsafe markup", () => {
    const html = [
      '<h1>Field Notes</h1><p>A <strong>small</strong> <em>note</em> with <a href="https://example.com">a link</a> and <code>x &lt; y</code>.</p>',
      "<ul><li>One</li><li>Two</li></ul>",
      "<blockquote>Quiet</blockquote>",
      '<pre><code class="language-js">const a = 1 &lt; 2\n</code></pre>',
      '<img src="/a.png" alt="Chart">',
      '<a href="javascript:alert(1)">unsafe</a>',
      "<script>alert(1)</script>",
    ].join("")
    const markdown = htmlToMarkdown(html)
    expect(markdown).toContain("# Field Notes")
    expect(markdown).toContain("A **small** _note_ with [a link](https://example.com) and `x < y`.")
    expect(markdown).toContain("- One\n- Two")
    expect(markdown).toContain("> Quiet")
    expect(markdown).toContain("```js\nconst a = 1 < 2\n```")
    expect(markdown).toContain("![Chart](/a.png)")
    expect(markdown).toContain("unsafe")
    expect(markdown).not.toContain("javascript:")
    expect(markdown).not.toContain("alert(1)")
    expect(htmlToMarkdown('<img src="/a.png" alt="Chart">', false)).not.toContain("![")
    expect(htmlToMarkdown('<img src="/a.png" alt="Chart">', false)).toContain("Chart")
  })

  it("formats prose while preserving fences, inline code and hard breaks", () => {
    const source = [
      "#  Title  ",
      "",
      "",
      "* one",
      "*  two  ",
      "",
      "Use `*not a bullet*` here.",
      "```",
      "*  keep this  ",
      "```",
      "",
    ].join("\n")
    const output = formatMarkdown(source)
    expect(output).toBe(
      "# Title\n\n- one\n- two  \n\nUse `*not a bullet*` here.\n\n```\n*  keep this  \n```\n",
    )
    expect(formatMarkdown("```\n# not a heading\n```")).toBe("```\n# not a heading\n```\n")
    expect(slugifyHeading("  Héllo, World!  ")).toBe("hello-world")
    expect(slugifyHeading("###")).toBe("section")
  })

  it("extracts link kinds once and skips fenced code", () => {
    const source = [
      "[Docs](https://example.com/docs) and ![Chart](/chart.png)",
      "<https://example.com/auto>",
      "A bare https://example.com/bare, and [again](https://example.com/docs).",
      "[ref]: https://example.com/ref",
      "```",
      "[hidden](https://example.com/hidden)",
      "```",
    ].join("\n")
    const links = extractMarkdownLinks(source)
    expect(links).toEqual([
      { kind: "link", text: "Docs", url: "https://example.com/docs" },
      { kind: "image", text: "Chart", url: "/chart.png" },
      { kind: "autolink", text: "https://example.com/auto", url: "https://example.com/auto" },
      { kind: "bare", text: "https://example.com/bare", url: "https://example.com/bare" },
      { kind: "reference", text: "ref", url: "https://example.com/ref" },
    ])
    const result = computeWith(definition, { mode: "links", text: source })
    expect(result.blocks[0]?.kind).toBe("table")
    expect(textOf(result)).toContain("- [Docs](https://example.com/docs)")
    expect(textOf(result)).not.toContain("/hidden")
    expect(noticeOf(computeWith(definition, { mode: "links", text: "plain text" }))?.title).toBe(
      "No links were found.",
    )
  })

  it("builds a linked TOC with depth, slug and duplicate handling", () => {
    const source = [
      "# Héllo, World!",
      "",
      "## Contents",
      "",
      "```",
      "# Not a heading",
      "```",
      "### Contents",
      "#### Too deep",
      "## Contents",
    ].join("\n")
    expect(markdownToc(source, 3)).toEqual([
      { level: 1, text: "Héllo, World!", slug: "hello-world" },
      { level: 2, text: "Contents", slug: "contents" },
      { level: 3, text: "Contents", slug: "contents-1" },
      { level: 2, text: "Contents", slug: "contents-2" },
    ])
    const result = computeWith(definition, { mode: "toc", text: source, maxDepth: 3 })
    expect(textOf(result)).toBe(
      "- [Héllo, World!](#hello-world)\n  - [Contents](#contents)\n    - [Contents](#contents-1)\n  - [Contents](#contents-2)",
    )
    expect(result.blocks[0]?.kind).toBe("code")
    expect(noticeOf(computeWith(definition, { mode: "toc", text: "plain" }))?.title).toBe(
      "No headings were found.",
    )
  })

  it("returns a notice for empty input instead of throwing", () => {
    const result = computeWith(definition, { mode: "format", text: "   " })
    expect(noticeOf(result)?.tone).toBe("error")
    expect(result.blocks).toHaveLength(1)
  })
})
