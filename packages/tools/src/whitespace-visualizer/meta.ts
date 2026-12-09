import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  'const name = "Ada";  ',
  "\treturn name;",
  "Two  spaces\u00a0and a tab\there.",
].join("\n")

export const meta = defineMeta({
  id: "whitespace-visualizer",
  kind: "compute",
  layout: "split-text",
  icon: "text",
  output: "text",
  accepts: ["text", "markdown", "json", "csv"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".json", ".csv", ".log"],
      placeholder: "Paste text, or drop a text file",
    }),
    showSpaces: F.toggle("Show spaces", true),
    showTabs: F.toggle("Show tabs", true),
    showLineEndings: F.toggle("Show line endings", true),
    highlightTrailing: F.toggle("Mark trailing whitespace", true, {
      hint: "Trailing spaces and tabs use a distinct marker, ␠ or ⇥.",
    }),
  },
  presets: [
    {
      slug: "whitespace-visualizer",
      name: "Whitespace Visualizer",
      description:
        "Reveal spaces, tabs, line endings and non-breaking spaces as visible markers without changing the original.",
      category: "developer",
      keywords: [
        "whitespace visualizer",
        "show spaces",
        "show tabs",
        "trailing whitespace",
        "invisible characters",
      ],
      copy: {
        example: "Two spaces and a tab → “Two··spaces→and” with trailing gaps marked",
        howTo: [
          "Paste the text or drop a text file",
          "Choose which whitespace markers to show",
          "Read the marked copy; the original text is not modified",
        ],
        faq: [
          {
            q: "Is the marked text a replacement for my file?",
            a: "No. The tool only draws the markers. The original characters are unchanged, and you would not want to paste the marked copy back as source.",
          },
          {
            q: "Why is a tab one arrow rather than a fixed number of spaces?",
            a: "A tab has no fixed width in text; the renderer uses the next tab stop. The arrow tells you a tab is there without pretending it is four spaces.",
          },
          {
            q: "What does ⍽ mean?",
            a: "It is a non-breaking space, which looks like a space but prevents a line break. It often arrives from copied web pages or word processors and is a common source of layout bugs.",
          },
        ],
      },
    },
  ],
})
