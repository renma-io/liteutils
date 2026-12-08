import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "Built in 2024, shipped in 2026. The 2025 draft stayed local."
const EMAIL_SAMPLE =
  "Write to ada@example.com or support@liteutils.site. The unread draft is not an address."

/** Ready-made expressions for the Regex Patterns page. */
export const REGEX_LIBRARY: Readonly<
  Record<string, { readonly pattern: string; readonly flags: string }>
> = {
  email: { pattern: "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}", flags: "g" },
  url: { pattern: "https?://[^\\s<>\"]+", flags: "gi" },
  phone: { pattern: "\\+?1?[-.\\s]?\\(?\\d{3}\\)?[-.\\s]?\\d{3}[-.\\s]?\\d{4}", flags: "g" },
  date: { pattern: "\\b\\d{4}-\\d{2}-\\d{2}\\b", flags: "g" },
  "hex-color": { pattern: "#(?:[0-9a-f]{3}|[0-9a-f]{6})\\b", flags: "gi" },
  ipv4: {
    pattern: "\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b",
    flags: "g",
  },
  uuid: {
    pattern: "\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b",
    flags: "gi",
  },
  slug: { pattern: "\\b[a-z0-9]+(?:-[a-z0-9]+)+\\b", flags: "g" },
  time: { pattern: "\\b(?:[01]\\d|2[0-3]):[0-5]\\d(?::[0-5]\\d)?\\b", flags: "g" },
} as const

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
    library: F.choice(
      "Pattern library",
      "custom",
      [
        ["custom", "Custom pattern"],
        ["email", "Email address"],
        ["url", "URL"],
        ["phone", "US phone number"],
        ["date", "ISO date"],
        ["hex-color", "Hex colour"],
        ["ipv4", "IPv4 address"],
        ["uuid", "UUID"],
        ["slug", "URL slug"],
        ["time", "24-hour time"],
      ],
      { control: "select" },
    ),
    pattern: F.text("Pattern", "\\d{4}", {
      mono: true,
      hint: "JavaScript regular expression source, without the surrounding slashes.",
      visibleWhen: { field: "library", is: ["custom"] },
    }),
    flags: F.text("Flags", "g", {
      mono: true,
      hint: "i, m, s, u, y or g. Matching always finds every result.",
      visibleWhen: { field: "library", is: ["custom"] },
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
    {
      slug: "regex-library",
      name: "Regex Patterns",
      description:
        "Pick a ready-made pattern for emails, URLs, phone numbers, dates or IDs and test it on your text.",
      category: "developer",
      keywords: ["regex patterns", "email regex", "url regex", "phone regex", "common regex"],
      defaults: { text: EMAIL_SAMPLE, library: "email", replacement: "" },
      copy: {
        example: "The email pattern finds ada@example.com and support@liteutils.site in the sample",
        howTo: [
          "Choose a pattern from the library",
          "Paste the text to search; the sample already contains examples",
          "Inspect each match, or add a replacement to preview the rewrite",
        ],
        faq: [
          {
            q: "Can I edit a library pattern?",
            a: "Pick Custom pattern and the Pattern and Flags fields appear with the library's text already filled in, ready to adjust.",
          },
          {
            q: "Are the patterns a full email validator?",
            a: "No. They find likely matches in text quickly. A valid address can have unusual quoted local parts, so check any address you actually send to with a stricter validator.",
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
