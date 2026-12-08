import { F, defineMeta } from "@liteutils/toolkit"

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const SAMPLE =
  "  \u201cLemon tart\u201d  \u2014  a   favourite  \n\n  \u201cLemon tart\u201d  \u2014  a   favourite  \n  Second   line  "

/**
 * Replaces the legacy `text-cleaner` page. The narrow operations at the top of
 * the choice are exact copies of the frozen v1 whitespace transforms
 * (CONTRACTS §11.5 rule 5): `trim`, `collapse-spaces` and
 * `remove-blank-lines`. `clean` runs the old six-toggle cleaner.
 */
export const meta = defineMeta({
  id: "text-cleaner",
  kind: "compute",
  layout: "split-text",
  icon: "sparkles",
  output: "text",
  accepts: ["text", "markdown", "csv"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md", ".csv"],
      placeholder: "Type or paste text, or drop a .txt, .md or .csv file",
    }),
    operation: F.choice("Action", "clean", [
      ["clean", "Clean up"],
      ["trim", "Trim edges"],
      ["collapse-spaces", "Collapse spaces"],
      ["remove-blank-lines", "Remove blank lines"],
    ]),
    trimEachLine: F.toggle("Trim each line", false, {
      visibleWhen: { field: "operation", is: ["trim"] },
      hint: "Remove whitespace at both ends of every line, not just the whole text.",
    }),
    trim: F.toggle("Trim each line", true, {
      visibleWhen: { field: "operation", is: ["clean"] },
    }),
    removeEmpty: F.toggle("Remove empty lines", true, {
      visibleWhen: { field: "operation", is: ["clean"] },
    }),
    punctuation: F.toggle("Clean quotes and dashes", true, {
      visibleWhen: { field: "operation", is: ["clean"] },
    }),
    collapseSpaces: F.toggle("Collapse repeated spaces", true, {
      visibleWhen: { field: "operation", is: ["clean"] },
    }),
    dedupe: F.toggle("Remove duplicate lines", true, {
      visibleWhen: { field: "operation", is: ["clean"] },
    }),
    sort: F.toggle("Sort A\u2013Z", false, {
      visibleWhen: { field: "operation", is: ["clean"] },
    }),
  },
  presets: [
    {
      slug: "text-cleaner",
      name: "Text Cleaner",
      description:
        "Trim edges, drop blank lines, straighten quotes and dashes, collapse spaces and dedupe lines.",
      category: "text",
      keywords: [
        "clean text",
        "remove blank lines",
        "collapse spaces",
        "smart quotes",
        "tidy text",
      ],
      legacySlugs: [],
      copy: {
        example: '\u201c  a  \u201d  and   more  \u2192 "a" and more',
        howTo: [
          "Paste the text, or drop a .txt, .md or .csv file",
          "Leave Action on Clean up and choose the cleanups you want",
          "Use Trim edges, Collapse spaces or Remove blank lines for a single cleanup",
        ],
        faq: [
          {
            q: "Does cleaning change the words themselves?",
            a: "No. It changes whitespace and common punctuation such as curly quotes and long dashes, not the words.",
          },
          {
            q: "Which cleanups run by default?",
            a: "Trimming, empty lines, quotes and dashes, repeated spaces and duplicate lines. Sorting is off until you ask for it.",
          },
        ],
      },
    },
    {
      slug: "remove-empty-lines",
      name: "Remove Empty Lines",
      description:
        "Remove every blank or whitespace-only line and keep the remaining lines exactly as they are.",
      category: "text",
      alsoIn: [],
      keywords: ["remove empty lines", "delete blank lines", "strip blank lines", "empty rows"],
      locked: { operation: "remove-blank-lines" },
      defaults: { operation: "remove-blank-lines" },
      copy: {
        example: "alpha, blank, beta → alpha, beta",
        howTo: [
          "Paste a list or drop a .txt, .md or .csv file",
          "The page removes lines that contain only spaces or tabs",
          "Copy the compacted list",
        ],
        faq: [
          {
            q: "What counts as an empty line?",
            a: "A line with nothing on it, or only spaces and tabs. A line with any other character stays, even when it is short.",
          },
          {
            q: "Does it remove spaces inside a line?",
            a: "No. Only whole blank lines are removed. Use Remove Extra Spaces when runs of spaces or tabs inside a line should collapse.",
          },
        ],
      },
    },
    {
      slug: "remove-extra-spaces",
      name: "Remove Extra Spaces",
      description:
        "Replace repeated spaces and tabs with a single space, keeping line breaks and words intact.",
      category: "text",
      alsoIn: [],
      keywords: ["remove extra spaces", "collapse spaces", "trim repeated spaces", "space cleaner"],
      locked: { operation: "collapse-spaces" },
      defaults: { operation: "collapse-spaces" },
      copy: {
        example: "one   two\t\tthree → one two three",
        howTo: [
          "Paste the text or drop a text file",
          "Every run of spaces and tabs becomes one space",
          "Copy the tightened text",
        ],
        faq: [
          {
            q: "Does it remove line breaks?",
            a: "No. Spaces and tabs on the same line collapse; newlines are left alone, so the paragraph structure survives.",
          },
          {
            q: "What happens to indentation?",
            a: "A run of leading spaces becomes one space rather than disappearing. Use Trim Whitespace when the indentation should be removed entirely.",
          },
        ],
      },
    },
    {
      slug: "trim-whitespace",
      name: "Trim Whitespace",
      description:
        "Trim leading and trailing whitespace from every line, leaving the line order and words alone.",
      category: "text",
      alsoIn: [],
      keywords: ["trim whitespace", "trim lines", "remove trailing spaces", "leading spaces"],
      locked: { operation: "trim", trimEachLine: true },
      defaults: { operation: "trim", trimEachLine: true },
      copy: {
        example: "  alpha  \n\tbeta\t → alpha\nbeta",
        howTo: [
          "Paste the text or drop a text file",
          "Each line loses the spaces and tabs at both ends",
          "Copy the trimmed lines",
        ],
        faq: [
          {
            q: "Does it trim the whole text or every line?",
            a: "Every line. A first or last line with padding is trimmed too, and blank lines stay in place as empty lines.",
          },
          {
            q: "Will it break indented code?",
            a: "Yes. Leading indentation is whitespace, so it is removed from every line. Use Trim edges on the whole document when the indentation is meaningful.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    operation: "clean",
    trimEachLine: false,
    trim: asBoolean(options["trim"], true),
    removeEmpty: asBoolean(options["removeEmpty"], true),
    punctuation: asBoolean(options["punctuation"], true),
    collapseSpaces: asBoolean(options["collapseSpaces"], true),
    dedupe: asBoolean(options["dedupe"], true),
    sort: asBoolean(options["sort"], false),
  }),
})
