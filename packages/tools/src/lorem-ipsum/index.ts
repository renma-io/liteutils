import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const LOREM_SENTENCES: ReadonlyArray<string> = [
  "Lorem ipsum dolor sit amet, consectetur adipiscing elit.",
  "Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.",
  "Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat.",
  "Duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur.",
  "Excepteur sint occaecat cupidatat non proident, sunt in culpa qui officia deserunt mollit anim id est laborum.",
  "Integer posuere erat a ante venenatis dapibus posuere velit aliquet.",
  "Cras mattis consectetur purus sit amet fermentum.",
  "Donec ullamcorper nulla non metus auctor fringilla.",
  "Maecenas faucibus mollis interdum.",
  "Vestibulum id ligula porta felis euismod semper.",
]

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

const wordCount = (text: string): number => text.match(WORD_PATTERN)?.length ?? 0

/** Copied from the frozen legacy generator, including its sentence cycle. */
const generate = (paragraphs: number, sentencesPerParagraph: number): string => {
  const fillerCount = LOREM_SENTENCES.length - 1
  const blocks: Array<string> = []
  for (let paragraph = 0; paragraph < paragraphs; paragraph += 1) {
    const block: Array<string> = []
    for (let sentence = 0; sentence < sentencesPerParagraph; sentence += 1) {
      if (paragraph === 0 && sentence === 0) {
        block.push(LOREM_SENTENCES[0] ?? "")
        continue
      }
      const offset = (paragraph * sentencesPerParagraph + sentence) % fillerCount
      block.push(LOREM_SENTENCES[1 + offset] ?? "")
    }
    blocks.push(block.join(" "))
  }
  return blocks.join("\n\n")
}

export default defineCompute(meta, {
  compute: (values) => {
    const paragraphs = Math.min(50, Math.max(1, Math.trunc(values.paragraphs)))
    const sentencesPerParagraph = Math.min(
      20,
      Math.max(1, Math.trunc(values.sentencesPerParagraph)),
    )
    const text = generate(paragraphs, sentencesPerParagraph)
    const sentences = paragraphs * sentencesPerParagraph
    return {
      primaryText: text,
      blocks: [
        B.code("text", text, { fileName: "placeholder.txt" }),
        B.stats([
          ["Paragraphs", String(paragraphs)],
          ["Sentences", String(sentences)],
          ["Words", String(wordCount(text))],
        ]),
        B.notice(
          "info",
          "Deterministic filler text.",
          "The same paragraph and sentence counts always produce the same classic sentence sequence. Nothing is fetched or generated on a server.",
        ),
      ],
    }
  },
})
