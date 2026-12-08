import { F, defineMeta } from "@liteutils/toolkit"

const TEXT_BEFORE = [
  "const total = price * quantity;",
  "if (total > 100) {",
  '  console.log("Large order");',
  "}",
  "return total;",
].join("\n")

const TEXT_AFTER = [
  "const total = price * quantity;",
  "if (total > 100) {",
  "  console.log(`Large order: ${total}`);",
  "}",
  "return total;",
].join("\n")

const JSON_BEFORE = JSON.stringify(
  {
    name: "Liteutils",
    tools: 12,
    local: true,
    tags: ["desk", "pdf"],
  },
  null,
  2,
)

const JSON_AFTER = JSON.stringify(
  {
    local: true,
    name: "Liteutils",
    tags: ["desk", "pdf", "images"],
    tools: 13,
  },
  null,
  2,
)

const MARKDOWN_BEFORE = [
  "# Release notes",
  "",
  "- Faster PDF splitting",
  "- New image presets",
  "",
  "The desk still runs locally.",
].join("\n")

const MARKDOWN_AFTER = [
  "# Release notes",
  "",
  "- Faster PDF splitting",
  "- New image and SQL presets",
  "",
  "The desk still runs locally.",
].join("\n")

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `text-diff` page. The implementation keeps the frozen
 * line diff, its 2,000-line guard and the unified-diff receipt byte for byte.
 * JSON mode canonicalises key order before the same line diff runs.
 */
export const meta = defineMeta({
  id: "diff-checker",
  kind: "compute",
  layout: "split-text",
  icon: "diff",
  output: "text",
  fields: {
    before: F.text("Original", TEXT_BEFORE, {
      multiline: true,
      mono: true,
      hint: "The version to compare from.",
    }),
    after: F.text("Revised", TEXT_AFTER, {
      multiline: true,
      mono: true,
      hint: "The version to compare against.",
    }),
    mode: F.choice(
      "Compare",
      "text",
      [
        ["text", "Text"],
        ["json", "JSON"],
      ],
      { control: "segmented" },
    ),
    ignoreWhitespace: F.toggle("Ignore whitespace", false, {
      visibleWhen: { field: "mode", is: ["text"] },
      hint: "Trim lines and collapse repeated spaces before comparing.",
    }),
  },
  presets: [
    {
      slug: "text-diff",
      name: "Text Diff",
      description:
        "Compare two versions of text or code line by line and copy a unified diff of what changed.",
      category: "text",
      alsoIn: [],
      keywords: ["text diff", "compare text", "code diff", "unified diff", "find changes"],
      defaults: { before: TEXT_BEFORE, after: TEXT_AFTER, mode: "text" },
      locked: { mode: "text" },
      copy: {
        example: "Two versions with one changed console.log → +1 −1, one hunk",
        howTo: [
          "Paste the original version and the revised version",
          "Leave Ignore whitespace off, or turn it on to compare trimmed, collapsed lines",
          "Read the changed lines and copy the unified diff",
        ],
        faq: [
          {
            q: "Can I ignore whitespace?",
            a: "Yes. Turn on Ignore whitespace and each line is trimmed with repeated spaces collapsed before the comparison. The diff still shows the original text.",
          },
          {
            q: "How large can the comparison be?",
            a: "Up to about 2,000 lines per side. Larger inputs stop before the diff table would freeze the tab.",
          },
        ],
      },
    },
    {
      slug: "diff-checker",
      name: "Diff Checker",
      description:
        "Compare two text or JSON versions, review the changed lines and copy a unified diff.",
      category: "developer",
      alsoIn: [],
      keywords: [
        "diff checker",
        "compare files",
        "find differences",
        "text comparison",
        "json diff",
      ],
      defaults: { before: TEXT_BEFORE, after: TEXT_AFTER, mode: "text" },
      copy: {
        example: "Two config versions → the changed line, its hunk and a unified diff",
        howTo: [
          "Paste both versions into the panes",
          "Choose Text for lines or JSON for canonical values",
          "Read the diff and copy the unified patch",
        ],
        faq: [
          {
            q: "What does JSON mode compare?",
            a: "JSON mode parses both sides, sorts object keys and pretty-prints the result before the line diff. Reordered keys alone therefore show no differences, while a changed value still does.",
          },
          {
            q: "Does it upload either file?",
            a: "No. Both panes are compared in the page with a local longest-common-subsequence diff; nothing leaves the browser.",
          },
        ],
      },
    },
    {
      slug: "json-diff",
      name: "JSON Diff",
      description:
        "Compare two JSON documents by value, ignoring key order, and copy the unified diff.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json diff", "compare json", "json difference", "json patch"],
      defaults: { before: JSON_BEFORE, after: JSON_AFTER, mode: "json" },
      locked: { mode: "json" },
      copy: {
        example: '{"b":2,"a":1} vs {"a":1,"b":2} → no differences',
        howTo: [
          "Paste the original JSON document",
          "Paste the revised JSON document",
          "Review the canonical line diff and copy it",
        ],
        faq: [
          {
            q: "Why does reordered JSON show no changes?",
            a: "Keys are sorted recursively before both documents are printed, so key order alone is not a difference. Values, array order and types still are.",
          },
          {
            q: "What if one side is not valid JSON?",
            a: "The page returns a notice with the parser's line and column instead of a diff, so the broken side can be fixed first.",
          },
        ],
      },
    },
    {
      slug: "markdown-diff",
      name: "Markdown Diff",
      description:
        "Compare two Markdown drafts line by line, ignoring trailing and repeated spaces, and copy the diff.",
      category: "text",
      alsoIn: [],
      keywords: ["markdown diff", "compare markdown", "docs diff", "draft changes"],
      defaults: {
        before: MARKDOWN_BEFORE,
        after: MARKDOWN_AFTER,
        mode: "text",
        ignoreWhitespace: true,
      },
      locked: { mode: "text", ignoreWhitespace: true },
      copy: {
        example: "Two release notes drafts → the one changed bullet",
        howTo: [
          "Paste both Markdown drafts",
          "Whitespace differences are ignored automatically",
          "Review the changed lines and copy the diff",
        ],
        faq: [
          {
            q: "Does it render Markdown?",
            a: "No. The comparison is line based, so headings, list markers and code fences are compared as text. That keeps the diff stable and easy to paste into review.",
          },
          {
            q: "Are wrapped lines treated as one line?",
            a: "No. Each source line is compared as written. Reflowing a paragraph therefore shows as changed lines, which is usually what a Markdown review should reveal.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    before: options["before"] ?? "",
    after: options["after"] ?? "",
    mode: "text",
    ignoreWhitespace: asBoolean(options["ignoreWhitespace"], false),
  }),
})
