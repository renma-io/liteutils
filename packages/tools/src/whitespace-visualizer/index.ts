import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { visualizeWhitespace } from "./visualize.ts"

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.length === 0) {
      return {
        blocks: [
          B.notice(
            "info",
            "Paste text to inspect.",
            "The visualizer needs at least one character; spaces and tabs alone are enough.",
          ),
        ],
      }
    }
    const result = visualizeWhitespace(values.text, {
      showSpaces: values.showSpaces,
      showTabs: values.showTabs,
      showLineEndings: values.showLineEndings,
      highlightTrailing: values.highlightTrailing,
    })
    return {
      primaryText: result.text,
      blocks: [
        B.code("text", result.text, { fileName: "whitespace.txt" }),
        B.stats([
          ["Lines", String(result.stats.lines)],
          ["Spaces", String(result.stats.spaces)],
          ["Tabs", String(result.stats.tabs)],
          ["Trailing lines", String(result.stats.trailingLines)],
          ["CRLF pairs", String(result.stats.crlf)],
          ["Non-breaking spaces", String(result.stats.nonBreaking)],
        ]),
        B.notice(
          "info",
          "Markers are for reading.",
          "· is a space, → is a tab, ␠ and ⇥ mark trailing whitespace, and ␊ is a line feed. The markers are not part of the original text.",
        ),
      ],
    }
  },
})
