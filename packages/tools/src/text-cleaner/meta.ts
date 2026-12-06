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
  ],
  legacyOptions: (options, _legacySlug) => ({
    operation: "clean",
    trim: asBoolean(options["trim"], true),
    removeEmpty: asBoolean(options["removeEmpty"], true),
    punctuation: asBoolean(options["punctuation"], true),
    collapseSpaces: asBoolean(options["collapseSpaces"], true),
    dedupe: asBoolean(options["dedupe"], true),
    sort: asBoolean(options["sort"], false),
  }),
})
