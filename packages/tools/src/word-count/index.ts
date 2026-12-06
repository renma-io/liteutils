import { B, defineCompute } from "@liteutils/toolkit"
import { statisticsText, textStatistics } from "../_shared/textStats.ts"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    const wpm = Math.max(1, values.wpm)
    const stats = textStatistics(values.text, wpm)
    const text = statisticsText(stats, wpm)

    return {
      primaryText: text,
      blocks: [
        B.metric("Words", String(stats.words), {
          caption: `${stats.characters.toLocaleString("en-US")} characters · ${stats.sentences} sentences`,
        }),
        B.stats([
          ["Characters", stats.characters.toLocaleString("en-US")],
          ["Without spaces", stats.charactersWithoutSpaces.toLocaleString("en-US")],
          ["Sentences", String(stats.sentences)],
          ["Paragraphs", String(stats.paragraphs)],
          ["Reading time", `${stats.readingTime} at ${wpm} wpm`],
        ]),
        B.code("text", text, { fileName: "word-count.txt" }),
      ],
    }
  },
})
