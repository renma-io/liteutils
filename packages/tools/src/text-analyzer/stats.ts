import {
  lineTotal,
  nonEmptyLineTotal,
  textStatistics,
  wordList,
  type TextStatistics,
} from "../_shared/textStats.ts"

export type TextFocus = "all" | "characters" | "lines" | "paragraphs" | "sentences" | "words"

export interface TextAnalysis extends TextStatistics {
  readonly lines: number
  readonly nonEmptyLines: number
}

export interface Headline {
  readonly label: string
  readonly value: string
  readonly caption: string
}

const number = (value: number): string => value.toLocaleString("en-US")

/**
 * One pass over the text feeds every counter. The shared `textStatistics`
 * module owns the word, grapheme, sentence and paragraph rules, so this page
 * agrees with Word Counter and the PDF text tools; lines are the only addition.
 */
export const analyzeText = (text: string, wpm: number): TextAnalysis => {
  const normalized = text.replace(/\r\n?/gu, "\n")
  const stats = textStatistics(normalized, wpm)
  return {
    ...stats,
    lines: lineTotal(normalized),
    nonEmptyLines: nonEmptyLineTotal(normalized),
  }
}

export const analysisReceipt = (stats: TextAnalysis, wpm: number): string =>
  [
    `Characters: ${number(stats.characters)}`,
    `Characters (without spaces): ${number(stats.charactersWithoutSpaces)}`,
    `Words: ${number(stats.words)}`,
    `Lines: ${number(stats.lines)} (${number(stats.nonEmptyLines)} non-empty)`,
    `Sentences: ${number(stats.sentences)}`,
    `Paragraphs: ${number(stats.paragraphs)}`,
    `Reading time: ${stats.readingTime} at ${wpm} wpm`,
  ].join("\n")

/** The headline metric follows the inventory focus; "all" leads with words. */
export const headlineFor = (stats: TextAnalysis, focus: TextFocus): Headline => {
  switch (focus) {
    case "characters":
      return {
        label: "Characters",
        value: number(stats.characters),
        caption: `${number(stats.charactersWithoutSpaces)} without spaces · ${number(stats.words)} words`,
      }
    case "lines":
      return {
        label: "Lines",
        value: number(stats.lines),
        caption: `${number(stats.nonEmptyLines)} non-empty · ${number(stats.words)} words`,
      }
    case "paragraphs":
      return {
        label: "Paragraphs",
        value: number(stats.paragraphs),
        caption: `${number(stats.lines)} lines · ${number(stats.sentences)} sentences`,
      }
    case "sentences":
      return {
        label: "Sentences",
        value: number(stats.sentences),
        caption: `${number(stats.words)} words · ${number(stats.paragraphs)} paragraphs`,
      }
    case "words":
      return {
        label: "Words",
        value: number(stats.words),
        caption: `${number(stats.characters)} characters · ${stats.readingTime} read`,
      }
    case "all":
      return {
        label: "Words",
        value: number(stats.words),
        caption: `${number(stats.characters)} characters · ${number(stats.sentences)} sentences`,
      }
    default: {
      const exhaustive: never = focus
      return exhaustive
    }
  }
}

/** Kept beside the shared rules so the word list and totals cannot drift. */
export const wordTotal = (text: string): number => wordList(text).length
