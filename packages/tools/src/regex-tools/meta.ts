import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE_TEXT = "Ada Lovelace, Grace Hopper, Katherine Johnson (v1.2)"
const SAMPLE_PATTERN = ",\\s*"

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  const normal = value.trim().toLowerCase()
  if (normal === "true" || normal === "on" || normal === "1") return true
  if (normal === "false" || normal === "off" || normal === "0") return false
  return fallback
}

const isMode = (value: string | undefined): value is "escape" | "extract" | "split" =>
  value === "escape" || value === "extract" || value === "split"

/**
 * One compute implementation serves the three inventory regex pages. The
 * pattern tools share a regex parser and a match scanner; the escape preset
 * hides the pattern and flag fields because they would never be read.
 */
export const meta = defineMeta({
  id: "regex-tools",
  kind: "compute",
  layout: "split-text",
  icon: "search",
  output: "text",
  accepts: ["text", "markdown", "json", "csv"],
  fields: {
    mode: F.choice(
      "Mode",
      "extract",
      [
        ["escape", "Escape"],
        ["extract", "Extract matches"],
        ["split", "Split"],
      ],
      {
        control: "select",
        hint: "Each page locks one mode; the shared implementation does the rest.",
      },
    ),
    text: F.text("Text", SAMPLE_TEXT, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".json", ".csv"],
      placeholder: "Type or paste text, or drop a text file",
    }),
    pattern: F.text("Pattern", SAMPLE_PATTERN, {
      mono: true,
      visibleWhen: { field: "mode", is: ["extract", "split"] },
      hint: "JavaScript regular expression source, without the surrounding slashes.",
    }),
    flags: F.text("Flags", "g", {
      mono: true,
      visibleWhen: { field: "mode", is: ["extract", "split"] },
      hint: "i, m, s, u or y. Matching always searches every result.",
    }),
    keepDelimiters: F.toggle("Keep matched separators", false, {
      visibleWhen: { field: "mode", is: ["split"] },
      hint: "Include each separator in the output between the pieces.",
    }),
  },
  presets: [
    {
      slug: "regex-escape",
      name: "Regex Escape",
      description:
        "Escape literal text so it can be pasted safely into a JavaScript regular expression.",
      category: "developer",
      keywords: [
        "regex escape",
        "escape regex",
        "literal string regex",
        "regex special characters",
      ],
      locked: { mode: "escape" },
      copy: {
        example: "a.b*c → a\\.b\\*c",
        howTo: [
          "Paste the literal text you want to match",
          "Copy the escaped result",
          "Paste it into your regular expression source",
        ],
        faq: [
          {
            q: "Which characters are escaped?",
            a: "The JavaScript regular-expression metacharacters: . * + ? ^ $ { } ( ) | [ ] and the backslash. Ordinary letters, numbers and spaces stay as they are.",
          },
          {
            q: "Should I escape slashes?",
            a: "Only when the expression is written between slashes, as in /pattern/. The source string itself does not need a slash escape.",
          },
        ],
      },
    },
    {
      slug: "regex-match-extractor",
      name: "Regex Match Extractor",
      description:
        "List every match and capture group a JavaScript regular expression finds in your text.",
      category: "developer",
      keywords: [
        "regex match extractor",
        "extract regex matches",
        "capture groups",
        "find all matches",
      ],
      locked: { mode: "extract" },
      copy: {
        example: ",\\s* on the sample names → 2 matches with their positions",
        howTo: [
          "Paste the text and enter a JavaScript regular expression",
          "Set flags; matching always searches for every result",
          "Inspect the match table or copy the matched text",
        ],
        faq: [
          {
            q: "How do I see capture groups?",
            a: "Put parentheses around each part you want to keep. The Groups column shows every numbered and named group for each match.",
          },
          {
            q: "Why does the table stop changing?",
            a: "A pattern that can match an empty string is advanced by one character per step. That prevents an infinite loop but can add empty matches; make the pattern more specific when that happens.",
          },
        ],
      },
    },
    {
      slug: "regex-splitter",
      name: "Regex Splitter",
      description: "Split text on a JavaScript regular expression and keep the pieces in order.",
      category: "developer",
      keywords: ["regex splitter", "split regex", "delimiter pattern", "split text"],
      locked: { mode: "split" },
      copy: {
        example: ",\\s* on the sample names → three name pieces",
        howTo: [
          "Paste the text and enter the separator pattern",
          "Keep matched separators on when you need the original punctuation",
          "Copy the pieces from the table or the joined output",
        ],
        faq: [
          {
            q: "How is this different from a normal split?",
            a: "The separator is a full JavaScript regular expression, so runs of spaces, mixed commas or repeated dashes can all be one rule.",
          },
          {
            q: "Why did I get one piece?",
            a: "No match means the whole text is the only piece. Check the pattern and flags in the match table of the extractor.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    mode: isMode(options["mode"]) ? options["mode"] : "extract",
    text: options["text"] ?? SAMPLE_TEXT,
    pattern: options["pattern"] ?? SAMPLE_PATTERN,
    flags: options["flags"] ?? "g",
    keepDelimiters: booleanOption(options["keepDelimiters"], false),
  }),
})
