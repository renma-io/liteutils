import { B, defineCompute } from "@liteutils/toolkit"
import { renderMarkdown } from "../_shared/markdown.ts"
import { wordList } from "../_shared/textStats.ts"
import { meta } from "./meta.ts"

const normalize = (text: string, lineEnding: "lf" | "crlf", finalNewline: boolean): string => {
  let source = text.replace(/\r\n?/gu, "\n").replace(/\n+$/u, "")
  if (finalNewline && source.length > 0) source += "\n"
  return lineEnding === "crlf" ? source.replace(/\n/gu, "\r\n") : source
}

const lineCount = (source: string): number => {
  const normalized = source.replace(/\r\n?/gu, "\n").replace(/\n$/u, "")
  return normalized.length === 0 ? 0 : normalized.split("\n").length
}

const headingCount = (source: string): number =>
  source
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .filter((line) => /^\s{0,3}#{1,6}\s+/u.test(line)).length

const linkCount = (source: string): number => source.match(/\[[^\]]+\]\([^)\s]+\)/gu)?.length ?? 0

export default defineCompute(meta, {
  compute: (values) => {
    const source = normalize(values.text, values.lineEnding, values.finalNewline)
    const preview = renderMarkdown(source)
    return {
      primaryText: source,
      blocks: [
        B.code("markdown", source, { fileName: "document.md" }),
        B.html(preview),
        B.stats([
          ["Lines", String(lineCount(source))],
          ["Words", String(wordList(source).length)],
          ["Headings", String(headingCount(source))],
          ["Links", String(linkCount(source))],
        ]),
      ],
    }
  },
})
