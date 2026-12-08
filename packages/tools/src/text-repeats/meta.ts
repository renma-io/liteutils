import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE =
  "The report is ready. The report is ready. We checked the report twice, and the report is still ready."

/**
 * Two readings of the same token stream. Words mode counts every repeated
 * word; phrases mode counts repeated runs of a chosen length. Both keep the
 * original token text and the first character position.
 */
export const meta = defineMeta({
  id: "text-repeats",
  kind: "compute",
  layout: "split-text",
  icon: "list",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    mode: F.choice(
      "Mode",
      "words",
      [
        ["words", "Repeated words"],
        ["phrases", "Repeated phrases"],
      ],
      { control: "segmented" },
    ),
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".markdown", ".csv"],
      placeholder: "Type or paste text, or drop a text file",
    }),
    phraseLength: F.number("Words per phrase", 3, {
      min: 2,
      max: 8,
      step: 1,
      unit: "words",
      visibleWhen: { field: "mode", is: ["phrases"] },
      hint: "A phrase is a run of this many neighbouring words. Longer runs are more specific.",
    }),
    minCount: F.number("Show at least", 2, {
      min: 2,
      max: 20,
      step: 1,
      unit: "times",
      hint: "Repeats below this count are left out of the table and the text output.",
    }),
    ignoreCase: F.toggle("Ignore case", true, {
      hint: "When off, The and the are different words and do not count together.",
    }),
  },
  presets: [
    {
      slug: "duplicate-word-finder",
      name: "Duplicate Word Finder",
      description:
        "Find words used more than once, count each repetition and flag doubled words such as “the the”.",
      category: "text",
      keywords: [
        "duplicate word finder",
        "repeated words",
        "word frequency",
        "find repeated words",
        "doubled words",
      ],
      locked: { mode: "words" },
      defaults: { text: SAMPLE, minCount: 2, ignoreCase: true },
      copy: {
        example: "“the report is ready” twice → report × 4, the × 4, is × 3 and ready × 3",
        howTo: [
          "Paste the text or drop a .txt or .md file",
          "Set the minimum count; two is the usual duplicate threshold",
          "Read the count, the first position and the doubled-word flag",
        ],
        faq: [
          {
            q: "Does a high count mean the writing is bad?",
            a: "Not by itself. Common words such as the, a and is repeat naturally. Use the counts for deliberate repetition, accidental doubled words and overused nouns or adjectives; judge each one in context.",
          },
          {
            q: "How are doubled words detected?",
            a: "A doubled word is a word token immediately followed by the same token, ignoring case and surrounding punctuation. The Adjacent column counts these pairs, so “the the” in the sample is visible even when the word also appears elsewhere.",
          },
          {
            q: "Are hyphenated words one token?",
            a: "Yes. A hyphen or apostrophe inside a word keeps it together, so “long-term” and “don’t” are single tokens. Leading and trailing punctuation is ignored.",
          },
        ],
      },
    },
    {
      slug: "repeated-phrase-finder",
      name: "Repeated Phrase Finder",
      description:
        "Find repeated runs of two to eight words and see where each phrase first appears in the text.",
      category: "text",
      keywords: [
        "repeated phrase finder",
        "duplicate phrases",
        "repeated n-grams",
        "find repeated sentences",
        "phrase frequency",
      ],
      locked: { mode: "phrases" },
      defaults: { text: SAMPLE, phraseLength: 3, minCount: 2, ignoreCase: true },
      copy: {
        example: "“the report is” appearing three times → the report is × 3",
        howTo: [
          "Paste the text and choose how many words make a phrase",
          "Set the minimum count",
          "Read each repeated phrase and its first character position",
        ],
        faq: [
          {
            q: "Why do overlapping phrases appear?",
            a: "The scanner moves one word at a time, so every neighbouring run is counted. A repeated five-word sentence therefore also produces its repeated three-word and four-word runs when those lengths are selected. Raise the phrase length for a more specific result.",
          },
          {
            q: "Does punctuation break a phrase?",
            a: "No. Punctuation is ignored when the tokens are collected, so “the report is ready. The report is” still counts the same four-word run across the full stop. That is useful for finding copy-paste repetition, but it does not try to parse sentences.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, legacySlug) => ({
    mode:
      options["mode"] === "phrases" || legacySlug === "repeated-phrase-finder"
        ? "phrases"
        : "words",
    text: options["text"] !== undefined && options["text"].length > 0 ? options["text"] : SAMPLE,
    phraseLength: Math.min(
      8,
      Math.max(2, Number.parseInt(options["phraseLength"] ?? "3", 10) || 3),
    ),
    minCount: Math.min(20, Math.max(2, Number.parseInt(options["minCount"] ?? "2", 10) || 2)),
    ignoreCase: options["ignoreCase"] !== "false" && options["ignoreCase"] !== "off",
  }),
})
