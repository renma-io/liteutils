import { B, defineCompute } from "@liteutils/toolkit"
import { renderMarkdown } from "../_shared/markdown.ts"
import { meta } from "./meta.ts"

const lineCount = (text: string): number =>
  text.length === 0 ? 0 : text.replace(/\r\n?/gu, "\n").split("\n").length

const headingCount = (text: string): number =>
  text
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .filter((line) => /^\s{0,3}#{1,6}\s+/u.test(line)).length

export default defineCompute(meta, {
  compute: (values) => {
    const html = renderMarkdown(values.text)
    return {
      primaryText: html,
      blocks: [
        B.html(html),
        B.stats([
          ["Lines", String(lineCount(values.text))],
          ["Headings", String(headingCount(values.text))],
          ["HTML characters", String(html.length)],
        ]),
        B.code("html", html, { fileName: "preview.html" }),
      ],
    }
  },
})
