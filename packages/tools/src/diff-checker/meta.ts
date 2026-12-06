import { F, defineMeta } from "@liteutils/toolkit"

const BEFORE = [
  "const total = price * quantity;",
  "if (total > 100) {",
  '  console.log("Large order");',
  "}",
  "return total;",
].join("\n")

const AFTER = [
  "const total = price * quantity;",
  "if (total > 100) {",
  "  console.log(`Large order: ${total}`);",
  "}",
  "return total;",
].join("\n")

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `text-diff` page. The implementation keeps the frozen
 * line diff, its 2,000-line guard and the unified-diff receipt byte for byte.
 */
export const meta = defineMeta({
  id: "diff-checker",
  kind: "compute",
  layout: "split-text",
  icon: "diff",
  output: "text",
  fields: {
    before: F.text("Original", BEFORE, {
      multiline: true,
      mono: true,
      hint: "The version to compare from.",
    }),
    after: F.text("Revised", AFTER, {
      multiline: true,
      mono: true,
      hint: "The version to compare against.",
    }),
    ignoreWhitespace: F.toggle("Ignore whitespace", false, {
      hint: "Trim lines and collapse repeated spaces before comparing.",
    }),
  },
  presets: [
    {
      slug: "text-diff",
      name: "Text Diff",
      description:
        "Compare two versions of text or code line by line and copy a unified diff of what changed.",
      category: "developer",
      keywords: ["text diff", "compare text", "code diff", "unified diff", "find changes"],
      legacySlugs: [],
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
  ],
  legacyOptions: (options, _legacySlug) => ({
    before: options["before"] ?? "",
    after: options["after"] ?? "",
    ignoreWhitespace: asBoolean(options["ignoreWhitespace"], false),
  }),
})
