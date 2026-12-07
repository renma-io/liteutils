/**
 * Word, character, sentence, paragraph and reading-time rules shared by the
 * text and PDF counters. The regex and grapheme segmentation are the frozen
 * `text.ts` behaviour, so both pages print the same receipt.
 */

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

export const wordList = (text: string): ReadonlyArray<string> => text.match(WORD_PATTERN) ?? []

const graphemes = (value: string): ReadonlyArray<string> => {
  if (typeof Intl.Segmenter === "function") {
    const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" })
    return Array.from(segmenter.segment(value), (part) => part.segment)
  }
  return Array.from(value)
}

export const sentenceTotal = (text: string): number => {
  const normalized = text.replace(/\s+/gu, " ").trim()
  if (normalized.length === 0) return 0
  const parts = normalized.split(/(?<=[.!?…])\s+/u).filter((part) => /[\p{L}\p{N}]/u.test(part))
  return parts.length === 0 ? (wordList(normalized).length > 0 ? 1 : 0) : parts.length
}

export const paragraphTotal = (text: string): number =>
  text
    .replace(/\r\n?/gu, "\n")
    .split(/\n[ \t]*\n/u)
    .filter((paragraph) => paragraph.trim().length > 0).length

/**
 * Line totals follow an editor's model: newline-separated rows, blank rows
 * counted, and a final newline does not invent an extra empty row. Empty text
 * has no lines.
 */
export const lineTotal = (text: string): number => {
  const normalized = text.replace(/\r\n?/gu, "\n")
  if (normalized.length === 0) return 0
  const lines = normalized.split("\n")
  if (lines[lines.length - 1] === "") lines.pop()
  return lines.length
}

export const nonEmptyLineTotal = (text: string): number =>
  text
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .filter((line) => line.trim().length > 0).length

export const formatReadingTime = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 min"
  const total = Math.max(1, Math.round(seconds))
  const minutes = Math.floor(total / 60)
  const rest = total % 60
  if (minutes === 0) return `${total} sec`
  return rest === 0 ? `${minutes} min` : `${minutes} min ${rest} sec`
}

export interface TextStatistics {
  readonly words: number
  readonly characters: number
  readonly charactersWithoutSpaces: number
  readonly sentences: number
  readonly paragraphs: number
  readonly readingTime: string
}

export const textStatistics = (text: string, wpm: number): TextStatistics => {
  const normalized = text.replace(/\r\n?/gu, "\n")
  const words = wordList(normalized).length
  const characters = graphemes(normalized).length
  const charactersWithoutSpaces = graphemes(normalized.replace(/\s/gu, "")).length
  return {
    words,
    characters,
    charactersWithoutSpaces,
    sentences: sentenceTotal(normalized),
    paragraphs: paragraphTotal(normalized),
    readingTime: formatReadingTime((words / Math.max(1, wpm)) * 60),
  }
}

/** The frozen six-line Word Tally receipt. */
export const statisticsText = (stats: TextStatistics, wpm: number): string =>
  [
    `Words: ${stats.words}`,
    `Characters (with spaces): ${stats.characters}`,
    `Characters (without spaces): ${stats.charactersWithoutSpaces}`,
    `Sentences: ${stats.sentences}`,
    `Paragraphs: ${stats.paragraphs}`,
    `Reading time: ${stats.readingTime} at ${wpm} wpm`,
  ].join("\n")
