import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { analysisReceipt, analyzeText, headlineFor } from "./stats.ts"

const fileNameFor = (focus: string): string =>
  focus === "all" ? "text-analysis.txt" : `${focus}-count.txt`

/**
 * Text in, a shared statistics receipt out. The whole page is synchronous, so
 * every counter updates on the first keystroke and the result is part of the
 * prerendered HTML for the default sample.
 */
export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Paste text to analyze.",
            "The counters need at least one character. Type or paste text, or drop a .txt or .md file.",
          ),
        ],
      }
    }

    const wpm = Math.max(1, values.wpm)
    const stats = analyzeText(values.text, wpm)
    const headline = headlineFor(stats, values.focus)
    const receipt = analysisReceipt(stats, wpm)

    return {
      primaryText: receipt,
      blocks: [
        B.metric(headline.label, headline.value, { caption: headline.caption }),
        B.stats([
          ["Characters", stats.characters.toLocaleString("en-US")],
          ["Without spaces", stats.charactersWithoutSpaces.toLocaleString("en-US")],
          ["Words", stats.words.toLocaleString("en-US")],
          ["Lines", `${stats.lines.toLocaleString("en-US")} (${stats.nonEmptyLines} non-empty)`],
          ["Sentences", stats.sentences.toLocaleString("en-US")],
          ["Paragraphs", stats.paragraphs.toLocaleString("en-US")],
          ["Reading time", `${stats.readingTime} at ${wpm} wpm`],
        ]),
        B.code("text", receipt, { fileName: fileNameFor(values.focus) }),
      ],
    }
  },
})
