import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { formatCss, minifyCss } from "./css.ts"
import { formatHtml, minifyHtml } from "./html.ts"

const textOf = (result: ReturnType<typeof computeWith>): string => result.primaryText ?? ""
const noticeOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  return block?.kind === "notice" ? block : undefined
}

describe("code-format", () => {
  it("declares the exact inventory presets, cross-listings and locks", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["css-formatter", "CSS Formatter", "developer"],
      ["css-minifier", "CSS Minifier", "developer"],
      ["html-formatter", "HTML Formatter", "developer"],
      ["html-minifier", "HTML Minifier", "developer"],
    ])
    expect(meta.presets[0]?.alsoIn).toEqual(["design"])
    expect(meta.presets.slice(1).every((preset) => (preset.alsoIn ?? []).length === 0)).toBe(true)
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { language: "css", operation: "format" },
      { language: "css", operation: "minify" },
      { language: "html", operation: "format" },
      { language: "html", operation: "minify" },
    ])
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.output).toBe("text")
    expect(meta.accepts).toEqual(["text"])
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    expect(textOf(results[0] ?? { blocks: [] })).toContain(".card, .card > a {")
    expect(textOf(results[1] ?? { blocks: [] })).toContain(".card")
    expect(textOf(results[2] ?? { blocks: [] })).toContain("<div>")
    expect(textOf(results[3] ?? { blocks: [] })).toContain("<div>")
  })

  it("preserves CSS strings, url() data and calc spacing through both operations", () => {
    const source = [
      "/* remove me */",
      ".card, .item > a {",
      '  content: "a  b; }";',
      "  background: url(data:image/svg+xml;utf8,<svg fill=%22%23fff%22></svg>);",
      "  width: calc(100% - 2px);",
      "}",
      "/*! keep me */",
    ].join("\n")
    const minified = minifyCss(source)
    expect(minified).not.toContain("remove me")
    expect(minified).toContain("/*! keep me */")
    expect(minified).toContain('content:"a  b; }"')
    expect(minified).toContain("url(data:image/svg+xml;utf8,<svg fill=%22%23fff%22></svg>)")
    expect(minified).toContain("calc(100% - 2px)")
    expect(minified).toContain(".card,.item > a{")
    expect(minified).not.toContain(";\n")
    const formatted = formatCss(source, 2)
    expect(formatted).toContain('  content: "a  b; }";')
    expect(formatted).toContain("  width: calc(100% - 2px);")
    expect(formatted).toContain(
      "  background: url(data:image/svg+xml;utf8,<svg fill=%22%23fff%22></svg>);",
    )
    expect(formatted).toContain(".item > a {")
    expect(formatCss("a:hover{color:red}")).toBe("a:hover {\n  color: red;\n}\n")
  })

  it("minifies HTML without touching raw elements or meaningful inline spaces", () => {
    const source = [
      "<div>  <span>one</span> <span>two</span>  </div>",
      "<pre>  keep  this",
      "  exactly  </pre>",
      "<textarea> a  b </textarea>",
      '<script>const x = "a  b"; if (a < b) { run() }</script>',
      '<style>.a { content: "x  y"; }</style>',
      "<!-- remove --><p>Hello <strong>world</strong>!</p>",
      "<!--[if IE]><p>old</p><![endif]-->",
    ].join("\n")
    const output = minifyHtml(source)
    expect(output).toContain("<span>one</span> <span>two</span>")
    expect(output).toContain("<pre>  keep  this\n  exactly  </pre>")
    expect(output).toContain("<textarea> a  b </textarea>")
    expect(output).toContain('<script>const x = "a  b"; if (a < b) { run() }</script>')
    expect(output).toContain('<style>.a { content: "x  y"; }</style>')
    expect(output).toContain("<p>Hello <strong>world</strong>!</p>")
    expect(output).toContain("<!--[if IE]><p>old</p><![endif]-->")
    expect(output).not.toContain("remove")
    expect(output).not.toContain(">  <")
  })

  it("formats HTML blocks while keeping raw contents byte for byte", () => {
    const source = [
      "<div><p>Hello <strong>world</strong>!</p>",
      "<pre>  keep  this",
      "  exactly  </pre>",
      '<script>const x = "a  b";</script>',
      "</div>",
    ].join("\n")
    const output = formatHtml(source, 2)
    expect(output).toContain("<div>")
    expect(output).toContain("<p>")
    expect(output).toContain("Hello <strong>world</strong>!")
    expect(output).toContain("</p>")
    expect(output).toContain("<pre>  keep  this\n  exactly  </pre>")
    expect(output).toContain('<script>const x = "a  b";</script>')
  })

  it("returns a notice for empty input and reports minified bytes", () => {
    const empty = computeWith(definition, { text: " ", language: "css", operation: "minify" })
    expect(noticeOf(empty)?.tone).toBe("error")
    expect(empty.blocks).toHaveLength(1)
    const result = computeWith(definition, {
      text: "/* note */ .a { color: red; }",
      language: "css",
      operation: "minify",
    })
    expect(textOf(result)).toBe(".a{color:red}")
    expect(result.blocks.some((block) => block.kind === "stats")).toBe(true)
  })
})
