import { B, defineCompute, fmt } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

const wordCount = (text: string): number => text.match(WORD_PATTERN)?.length ?? 0

export default defineCompute(meta, {
  compute: (values) => {
    const words = wordCount(values.text)
    const reading = fmt.duration((words / values.wpm) * 60)
    const speaking = fmt.duration((words / values.speakingWpm) * 60)
    const primaryText = [
      `Words: ${words}`,
      `Reading: ${reading} (${values.wpm} wpm)`,
      `Speaking: ${speaking} (${values.speakingWpm} wpm)`,
    ].join("\n")

    return {
      primaryText,
      blocks: [
        B.metric("Reading time", reading, {
          caption: `${values.wpm} words per minute`,
        }),
        B.stats([
          ["Words", String(words)],
          ["Reading", `${reading} at ${values.wpm} wpm`],
          ["Speaking", `${speaking} at ${values.speakingWpm} wpm`],
        ]),
        B.code("text", primaryText, { fileName: "reading-time.txt" }),
      ],
    }
  },
})
