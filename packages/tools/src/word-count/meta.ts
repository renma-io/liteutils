import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE =
  "Hello world. This is the second sentence.\n\nA new paragraph follows with a few more words."

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Replaces the frozen Word Tally page. It keeps the old `word-count` URL, the
 * `wpm` option and the six-line receipt, so the text starters that chain
 * through it still behave exactly as they did in v1.
 */
export const meta = defineMeta({
  id: "word-count",
  kind: "compute",
  layout: "split-text",
  icon: "type",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    wpm: F.number("Reading speed", 200, {
      min: 50,
      max: 1000,
      step: 10,
      unit: "wpm",
      hint: "Used for the reading-time estimate. 200 wpm is a comfortable adult pace.",
    }),
  },
  presets: [
    {
      slug: "word-count",
      name: "Word Counter",
      description: "Count words, characters, sentences and paragraphs, with a reading-time estimate.",
      category: "text",
      alsoIn: ["data"],
      keywords: ["word counter", "character count", "sentence count", "reading time"],
      featured: true,
      copy: {
        example: "“Hello world.” → 2 words, 12 characters, 1 sentence",
        howTo: [
          "Paste or drop the text you want to measure",
          "Set the reading speed if 200 words per minute is not right",
          "Read the counts and copy the six-line receipt",
        ],
        faq: [
          {
            q: "How are words counted?",
            a: "Runs of letters and numbers, including internal apostrophes and hyphens, count as one word. Punctuation and whitespace separate words.",
          },
          {
            q: "Does the reading time include the title?",
            a: "Everything in the text field is counted. Remove a heading first if you only want the body copy measured.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    wpm: Math.min(1000, Math.max(50, numberOption(options["wpm"], 200))),
  }),
})
