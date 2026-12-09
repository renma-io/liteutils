import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import { splitThread } from "./split.ts"

const lengthOf = (value: string): number => Array.from(value).length

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return {
        blocks: [
          B.notice("info", "Paste the thread first.", "The splitter needs a sentence or two."),
        ],
      }
    }
    let result
    try {
      result = splitThread(values.text, {
        limit: values.limit,
        numbering: values.numbering,
        breakWords: values.breakWords,
      })
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "That post limit cannot be used.",
            cause instanceof Error ? cause.message : "Enter a positive character limit.",
          ),
        ],
      }
    }
    const text = result.posts.join("\n\n")
    const over = result.posts.filter((post) => lengthOf(post) > values.limit).length
    return {
      primaryText: text,
      blocks: [
        B.code("text", text, { fileName: "thread.txt" }),
        B.stats([
          ["Posts", String(result.posts.length)],
          ["Words", String(result.words)],
          ["Limit", `${values.limit} characters`],
          ["Longest post", `${result.longest} characters`],
          ["Over the limit", String(over)],
        ]),
        B.notice(
          "info",
          "Counts are a guide.",
          over > 0
            ? "Some posts are longer than the limit because a single word could not be cut; turn on Split very long words to break them."
            : "Numbering is included in each post length. Platforms can count links and emoji differently, so check their own counter before posting.",
        ),
      ],
    }
  },
})
