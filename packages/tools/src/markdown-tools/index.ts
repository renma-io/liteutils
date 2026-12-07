import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { extractMarkdownLinks, formatMarkdown, htmlToMarkdown, markdownToc } from "./markdown.ts"
import { meta } from "./meta.ts"

type MarkdownValues = ValuesOf<typeof meta.fields>

const failure = (message: string): Result => ({
  blocks: [B.notice("error", "Paste some Markdown first.", message)],
  primaryText: message,
})

const requireText = (values: MarkdownValues): Result | undefined =>
  values.text.trim().length === 0 ? failure("The input pane is empty.") : undefined

const html = (values: MarkdownValues): Result => {
  const output = htmlToMarkdown(values.text, values.keepImages)
  if (output.trim().length === 0) {
    return {
      blocks: [
        B.notice(
          "info",
          "No text was found.",
          "The fragment contained no readable text after scripts, styles and unsupported tags were removed.",
        ),
      ],
      primaryText: "",
    }
  }
  return {
    primaryText: output,
    blocks: [
      B.code("markdown", output, { fileName: "converted.md" }),
      B.stats([
        ["Lines", String(output.split("\n").length)],
        ["Characters", String(output.length)],
        ["Images", String((output.match(/!\[[^\]]*\]\([^)]*\)/gu) ?? []).length)],
        ["Links", String((output.match(/(?<!!)\[[^\]]+\]\([^)]*\)/gu) ?? []).length)],
      ]),
    ],
  }
}

const format = (values: MarkdownValues): Result => {
  const output = formatMarkdown(values.text)
  return {
    primaryText: output,
    blocks: [
      B.code("markdown", output, { fileName: "formatted.md" }),
      B.stats([
        ["Lines", String(output.split("\n").length)],
        ["Characters", String(output.length)],
        ["Headings", String((output.match(/^#{1,6}\s/gu) ?? []).length)],
      ]),
    ],
  }
}

const links = (values: MarkdownValues): Result => {
  const found = extractMarkdownLinks(values.text)
  if (found.length === 0) {
    return {
      blocks: [
        B.notice(
          "info",
          "No links were found.",
          "Add an inline link, image, reference definition, autolink or bare URL, then try again.",
        ),
      ],
      primaryText: "",
    }
  }
  const markdown = found
    .map((link) => `- [${link.text.length > 0 ? link.text : link.url}](${link.url})`)
    .join("\n")
  return {
    primaryText: markdown,
    blocks: [
      B.table(
        ["#", "Kind", "Text", "URL"],
        found.map((link, index) => [String(index + 1), link.kind, link.text, link.url]),
        { title: `${found.length} link${found.length === 1 ? "" : "s"}`, csvName: "links.csv" },
      ),
      B.stats([
        ["Links", String(found.length)],
        ["Images", String(found.filter((link) => link.kind === "image").length)],
        ["External", String(found.filter((link) => /^https?:/iu.test(link.url)).length)],
      ]),
    ],
  }
}

const toc = (values: MarkdownValues): Result => {
  const entries = markdownToc(values.text, Math.min(6, Math.max(1, Math.trunc(values.maxDepth))))
  if (entries.length === 0) {
    return {
      blocks: [
        B.notice(
          "info",
          "No headings were found.",
          "Add Markdown headings such as ## Section, or raise Deepest heading to include deeper levels.",
        ),
      ],
      primaryText: "",
    }
  }
  const output = entries
    .map((entry) => `${"  ".repeat(entry.level - 1)}- [${entry.text}](#${entry.slug})`)
    .join("\n")
  return {
    primaryText: output,
    blocks: [
      B.code("markdown", output, { fileName: "toc.md" }),
      B.stats([
        ["Headings", String(entries.length)],
        ["Deepest", `h${Math.max(...entries.map((entry) => entry.level))}`],
        ["Links", String(entries.length)],
      ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    const empty = requireText(values)
    if (empty !== undefined) return empty
    switch (values.mode) {
      case "html":
        return html(values)
      case "links":
        return links(values)
      case "toc":
        return toc(values)
      case "format":
        return format(values)
    }
  },
})
