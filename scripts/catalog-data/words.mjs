import { checkboxField, numberField, options, selectField, textField } from "./_helpers.mjs"

const markdownExample = [
  "# Field Notes",
  "",
  "A **small** demo with *emphasis*, `inline code`, and a [safe link](https://example.com).",
  "",
  "- Count words",
  "- Sort lines",
  "",
  "> Quiet work, kept on the desk.",
  "",
  "| Tool | Drawer |",
  "| --- | --- |",
  "| Word Tally | Words |",
  "",
  "```js",
  "const local = true",
  "```",
  "",
  "---",
].join("\n")

export default {
  "word-count": {
    fields: [
      numberField("wpm", "Reading speed", 200, {
        min: 50,
        max: 1000,
        step: 10,
        unit: "wpm",
        hint: "Used for the reading-time estimate. 200 wpm is a comfortable adult pace.",
      }),
    ],
    exampleInput: {
      wpm: "200",
      text: "Hello world. This is the second sentence.\n\nA new paragraph follows with a few more words.",
    },
  },
  "case-converter": {
    fields: [
      selectField(
        "mode",
        "Convert to",
        "title",
        options(
          ["upper", "UPPER CASE"],
          ["lower", "lower case"],
          ["title", "Title Case"],
          ["sentence", "Sentence case"],
          ["camel", "camelCase"],
          ["snake", "snake_case"],
          ["kebab", "kebab-case"],
          ["constant", "CONSTANT_CASE"],
        ),
      ),
    ],
    exampleInput: { mode: "title", text: "hello world" },
  },
  "find-replace": {
    fields: [
      textField("search", "Find", "cat", { placeholder: "Text or pattern" }),
      textField("replace", "Replace with", "dog", { placeholder: "Leave empty to delete" }),
      selectField(
        "mode",
        "Search mode",
        "plain",
        options(["plain", "Plain text"], ["regex", "Regular expression"]),
      ),
      textField("flags", "Regex flags", "gi", {
        hint: "Only used in regex mode. Use $1 for a capture group.",
      }),
      checkboxField("all", "Replace every match", true),
    ],
    exampleInput: {
      search: "cat",
      replace: "dog",
      mode: "plain",
      flags: "gi",
      all: "true",
      text: "The cat sat on the cat mat.",
    },
  },
  "remove-duplicate-lines": {
    fields: [
      checkboxField("trim", "Trim each line", false),
      checkboxField("ignoreCase", "Ignore case", false),
    ],
    exampleInput: {
      trim: "false",
      ignoreCase: "false",
      text: "apple\nbanana\napple\ncherry\nbanana",
    },
  },
  "sort-lines": {
    fields: [
      selectField(
        "order",
        "Sort by",
        "alphabetical",
        options(
          ["alphabetical", "Alphabetical"],
          ["natural", "Natural"],
          ["length", "Line length"],
          ["numeric", "Numeric"],
        ),
      ),
      selectField(
        "direction",
        "Direction",
        "asc",
        options(["asc", "Ascending"], ["desc", "Descending"]),
      ),
      checkboxField("ignoreCase", "Ignore case", false),
    ],
    exampleInput: {
      order: "alphabetical",
      direction: "asc",
      ignoreCase: "false",
      text: "banana\nApple\ncherry\napple",
    },
  },
  "markdown-preview": {
    fields: [],
    exampleInput: { text: markdownExample },
  },
  "markdown-to-html": {
    fields: [
      textField("title", "Document title", "Field Notes", {
        hint: "Used for the browser tab and the standalone HTML file.",
      }),
    ],
    exampleInput: { title: "Field Notes", text: markdownExample },
  },
  "slug-generator": {
    fields: [
      selectField("separator", "Separator", "-", options(["-", "Hyphen"], ["_", "Underscore"])),
    ],
    exampleInput: { separator: "-", text: "Crème brûlée at Café, 2026!" },
  },
  "reading-time": {
    fields: [
      numberField("wpm", "Reading speed", 200, {
        min: 50,
        max: 1000,
        step: 10,
        unit: "wpm",
      }),
      numberField("speakingWpm", "Speaking speed", 130, {
        min: 50,
        max: 500,
        step: 10,
        unit: "wpm",
      }),
    ],
    exampleInput: {
      wpm: "200",
      speakingWpm: "130",
      text: "Reading speed is personal. A quiet page should move at a comfortable pace, with room for a second look.\n\nThis sample gives the estimate something to chew on, but it is still only a guide. Adjust the words-per-minute fields to match your own pace.",
    },
  },
  flashcards: {
    fields: [
      textField("separator", "Card separator", "|", {
        hint: "Each line becomes one card.",
      }),
    ],
    exampleInput: {
      separator: "|",
      text: "capital of France? | Paris\nlargest planet? | Jupiter\n2 + 2 | 4",
    },
  },
  "lorem-ipsum": {
    inputMode: "none",
    archetype: "calculator-generator",
    engineId: "native",
    fields: [
      numberField("paragraphs", "Paragraphs", 3, { min: 1, max: 50, step: 1 }),
      numberField("sentencesPerParagraph", "Sentences per paragraph", 4, {
        min: 1,
        max: 20,
        step: 1,
      }),
    ],
    exampleInput: {
      paragraphs: "3",
      sentencesPerParagraph: "4",
      text: "Three paragraphs of classic filler text.",
    },
  },
  "text-cleaner": {
    fields: [
      checkboxField("trim", "Trim each line", true),
      checkboxField("removeEmpty", "Remove empty lines", true),
      checkboxField("punctuation", "Clean quotes and dashes", true),
      checkboxField("collapseSpaces", "Collapse repeated spaces", true),
      checkboxField("dedupe", "Remove duplicate lines", true),
      checkboxField("sort", "Sort A–Z", false),
    ],
    exampleInput: {
      trim: "true",
      removeEmpty: "true",
      punctuation: "true",
      collapseSpaces: "true",
      dedupe: "true",
      sort: "false",
      text: "  \u201CHello\u201D \u2014 world!  \n\n  \u201CHello\u201D \u2014 world!  \n  Second   line  ",
    },
  },
}
