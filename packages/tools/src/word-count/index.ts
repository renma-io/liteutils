import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

const wordList = (text: string): ReadonlyArray<string> => text.match(WORD_PATTERN) ?? []

const graphemes = (value: string): ReadonlyArray<string> => {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    return Array.from(segmenter.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

const sentenceTotal = (text: string): number => {
  const normalized = text.replace(/\s+/gu, " ").trim()
  if (normalized.length === 0) return 0
  const parts = normalized.split(/(?<=[.!?…])\s+/u).filter((part) => /[\p{L}\p{N}]/u.test(part))
  return parts.length === 0 ? (wordList(normalized).length > 0 ? 1 : 0) : parts.length
}

const paragraphTotal = (text: string): number =>
  text
    .replace(/\r\n?/gu, "\n")
    .split(/\n[ \t]*\n/u)
    .filter((paragraph) => paragraph.trim().length > 0).length

const formatDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 min"
  const total = Math.max(1, Math.round(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes === 0) return `${total} sec`
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} sec`
}

export default defineCompute(meta, {
  compute: (values) => {
    const wpm = Math.max(1, values.wpm)
    const normalized = values.text.replace(/\r\n?/gu, "\n")
    const words = wordList(normalized).length
    const characters = graphemes(normalized).length
    const charactersWithoutSpaces = graphemes(normalized.replace(/\s/gu, "")).length
    const sentences = sentenceTotal(normalized)
    const paragraphs = paragraphTotal(normalized)
    const readingTime = formatDuration((words / wpm) * 60)
    const text = [
      `Words: ${words}`,
      `Characters (with spaces): ${characters}`,
      `Characters (without spaces): ${charactersWithoutSpaces}`,
      `Sentences: ${sentences}`,
      `Paragraphs: ${paragraphs}`,
      `Reading time: ${readingTime} at ${wpm} wpm`,
    ].join("\n")

    return {
      primaryText: text,
      blocks: [
        B.metric("Words", String(words), {
          caption: `${characters.toLocaleString("en-US")} characters · ${sentences} sentences`,
        }),
        B.stats([
          ["Characters", characters.toLocaleString("en-US")],
          ["Without spaces", charactersWithoutSpaces.toLocaleString("en-US")],
          ["Sentences", String(sentences)],
          ["Paragraphs", String(paragraphs)],
          ["Reading time", `${readingTime} at ${wpm} wpm`],
        ]),
        B.code("text", text, { fileName: "word-count.txt" }),
      ],
    }
  },
})
