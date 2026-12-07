import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "The quiet fox writes a small note. It counts every word and every line.",
  "",
  "A second paragraph adds a question: does the text fit?",
  "",
  "Yes. Three paragraphs are enough for a quick check.",
].join("\n")

const FOCUS_OPTIONS = [
  ["all", "All counts"],
  ["characters", "Characters"],
  ["words", "Words"],
  ["sentences", "Sentences"],
  ["paragraphs", "Paragraphs"],
  ["lines", "Lines"],
] as const

/**
 * One compute pass serves the six inventory text counters. Character Counter
 * and Word Counter lock the inventory focus; the line, paragraph and sentence
 * pages start on their own focus but keep the selector available. The new
 * `word-counter` page is called Word Count Checker because `/word-count`
 * already owns the name Word Counter and its saved recipes.
 */
export const meta = defineMeta({
  id: "text-analyzer",
  kind: "compute",
  layout: "split-text",
  icon: "type",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    wpm: F.number("Reading speed", 200, {
      min: 50,
      max: 1000,
      step: 10,
      unit: "wpm",
      hint: "Used for the reading-time line. 200 words per minute is a comfortable pace.",
    }),
    focus: F.choice("Headline count", "all", FOCUS_OPTIONS, {
      control: "select",
      hint: "The table shows every count; this chooses the number in the large answer.",
    }),
  },
  presets: [
    {
      slug: "character-counter",
      name: "Character Counter",
      description:
        "Count characters with and without spaces, plus words, lines and sentences in one pass.",
      category: "text",
      keywords: ["character counter", "character count", "letters", "count characters"],
      locked: { focus: "characters" },
      copy: {
        example: "“Hello, world!” → 13 characters, 10 without spaces",
        howTo: [
          "Paste or drop the text you want to measure",
          "Read the character total and the without-spaces count",
          "Copy the receipt or adjust the reading speed",
        ],
        faq: [
          {
            q: "How are emoji and accented letters counted?",
            a: "The counter uses grapheme clusters, so one visible character counts once even when it is composed of several code points. An accented letter and a family emoji each count as one character.",
          },
          {
            q: "Do spaces and line breaks count?",
            a: "Yes in the main total. The without-spaces line removes spaces, tabs and line breaks, which is the count social and form limits usually expect.",
          },
        ],
      },
    },
    {
      slug: "line-counter",
      name: "Line Counter",
      description:
        "Count every line, blank line and non-empty line, with word and character totals beside it.",
      category: "text",
      keywords: ["line counter", "count lines", "number of lines", "blank lines"],
      defaults: { focus: "lines" },
      copy: {
        example: "a 40-line script with 6 blank lines → 40 lines, 34 non-empty",
        howTo: [
          "Paste or drop the text or script",
          "Read the line total and the non-empty count",
          "Copy the receipt for the full breakdown",
        ],
        faq: [
          {
            q: "What counts as a line?",
            a: "Every newline-separated row, including blank rows. The non-empty count leaves out rows that contain only spaces or tabs. A final newline does not create an extra empty row.",
          },
          {
            q: "Is a wrapped paragraph one line?",
            a: "Yes. Lines follow the newline characters in the text, not the visual wrapping of the page, so a long paragraph that wraps on screen is still one line.",
          },
        ],
      },
    },
    {
      slug: "paragraph-counter",
      name: "Paragraph Counter",
      description:
        "Count paragraphs separated by blank lines, with sentence, line and word totals beside them.",
      category: "text",
      keywords: ["paragraph counter", "count paragraphs", "paragraph count", "blank line"],
      defaults: { focus: "paragraphs" },
      copy: {
        example: "three blocks separated by blank lines → 3 paragraphs",
        howTo: [
          "Paste or drop the document text",
          "Read the paragraph total and the line count",
          "Use the receipt when you need every count at once",
        ],
        faq: [
          {
            q: "What separates two paragraphs?",
            a: "A blank line, meaning a newline with only optional spaces or tabs before the next newline. A single line break inside a block stays part of the same paragraph.",
          },
          {
            q: "Do headings and list items count?",
            a: "Every non-empty block counts. A heading followed immediately by body text without a blank line is one paragraph, so separate the heading when you want it counted on its own.",
          },
        ],
      },
    },
    {
      slug: "sentence-counter",
      name: "Sentence Counter",
      description:
        "Count sentences and see the words, paragraphs and reading time behind the total.",
      category: "text",
      keywords: ["sentence counter", "count sentences", "number of sentences", "sentence count"],
      defaults: { focus: "sentences" },
      copy: {
        example: "Two short sentences. One question? → 3 sentences",
        howTo: [
          "Paste or drop the text",
          "Read the sentence total and the words beside it",
          "Copy the receipt for paragraphs, lines and reading time",
        ],
        faq: [
          {
            q: "How are sentences split?",
            a: "A sentence ends at a period, exclamation mark, question mark or ellipsis followed by whitespace. Fragments without closing punctuation join the next sentence, and abbreviations with periods can add a false break.",
          },
          {
            q: "Does a list count as one sentence?",
            a: "Each list line without terminal punctuation runs into the next line, so a list can contribute fewer sentences than rows. Add punctuation when the count matters.",
          },
        ],
      },
    },
    {
      slug: "text-analyzer",
      name: "Text Analyzer",
      description:
        "Read characters, words, lines, sentences, paragraphs and reading time from one piece of text.",
      category: "text",
      keywords: ["text analyzer", "text statistics", "readability counts", "text analysis"],
      copy: {
        example: "one page of notes → characters, words, lines, sentences and reading time",
        howTo: [
          "Paste or drop the text you want to profile",
          "Scan the headline total and the full table",
          "Copy the receipt, or set the reading speed first",
        ],
        faq: [
          {
            q: "What does the analyzer measure?",
            a: "It reports characters with and without spaces, words, lines, non-empty lines, sentences, paragraphs and an estimated reading time. Every count comes from the same pass over the text.",
          },
          {
            q: "Is the text uploaded?",
            a: "No. The counters run in this tab and the text never leaves the browser.",
          },
        ],
      },
    },
    {
      slug: "word-counter",
      name: "Word Count Checker",
      description:
        "Check the word total with characters, lines, sentences, paragraphs and reading time.",
      category: "text",
      keywords: ["word counter", "word count", "count words", "word checker"],
      locked: { focus: "words" },
      copy: {
        example: "“The quiet fox” → 3 words, 13 characters, 1 line",
        howTo: [
          "Paste or drop the text",
          "Read the word total and the character count",
          "Copy the seven-line receipt when you need the rest",
        ],
        faq: [
          {
            q: "How are words counted?",
            a: "Runs of letters and numbers count as one word, including internal apostrophes and hyphens. Punctuation and whitespace separate words, so “don’t” is one word and “well-known” is one word.",
          },
          {
            q: "How is this different from Word Counter?",
            a: "This is the focused word preset from the text-analyzer group. The original Word Counter keeps its own URL and six-line receipt; both pages share the same counting rules.",
          },
        ],
      },
    },
  ],
})
