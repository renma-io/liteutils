import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "Built in 2024, shipped in 2026. The 2025 draft stayed local."

export const meta = defineMeta({
  id: "regex-tester",
  kind: "compute",
  layout: "split-text",
  icon: "search",
  output: "text",
  accepts: ["text", "markdown", "json", "csv"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".json", ".csv"],
      placeholder: "Type or paste text, or drop a text file",
    }),
    pattern: F.text("Pattern", "\\d{4}", {
      mono: true,
      hint: "JavaScript regular expression source, without the surrounding slashes.",
    }),
    flags: F.text("Flags", "g", {
      mono: true,
      hint: "i, m, s, u, y or g. Matching always finds every result.",
    }),
    replacement: F.text("Replace with", "[$&]", {
      mono: true,
      hint: "Optional. Use $1 for a capture group and $& for the whole match.",
    }),
  },
  presets: [
    {
      slug: "regex-tester",
      name: "Regex Tester",
      description:
        "Test a JavaScript regular expression, inspect every match and capture group, and preview a replacement.",
      category: "developer",
      keywords: [
        "regex tester",
        "regular expression",
        "capture groups",
        "pattern match",
        "regex replace",
      ],
      legacySlugs: [],
      copy: {
        example: "\\d{4} on the sample → 3 matches, each wrapped in brackets",
        howTo: [
          "Paste the text and enter a JavaScript regular expression",
          "Set flags; matching always searches for every result",
          "Inspect the match table and copy the replaced text",
        ],
        faq: [
          {
            q: "Which regex flavor is used?",
            a: "The browser's JavaScript engine. Lookarounds, named groups and Unicode property escapes follow the JavaScript version installed in your browser.",
          },
          {
            q: "Why is my pattern matching more than I expected?",
            a: "The tester adds the global flag so every match is shown. Quantifiers are greedy by default; add a question mark such as .*? to stop at the first opportunity.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    pattern: options["pattern"] ?? "\\d{4}",
    flags: options["flags"] ?? "g",
    replacement: options["replacement"] ?? "[$&]",
  }),
})
