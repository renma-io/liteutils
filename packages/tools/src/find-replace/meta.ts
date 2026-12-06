import { F, defineMeta } from "@liteutils/toolkit"

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `find-replace` page. `search` becomes the new `find`
 * field; every other old option id is kept so rule 3 can carry old recipes
 * over without a lookup table.
 */
export const meta = defineMeta({
  id: "find-replace",
  kind: "compute",
  layout: "split-text",
  icon: "replace",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", "The cat sat on the mat while the cat watched.", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    find: F.text("Find", "cat", { placeholder: "Text or pattern" }),
    replace: F.text("Replace with", "dog", { placeholder: "Leave empty to delete" }),
    mode: F.choice("Search mode", "plain", [
      ["plain", "Plain text"],
      ["regex", "Regular expression"],
    ]),
    flags: F.text("Regex flags", "gi", {
      advanced: true,
      visibleWhen: { field: "mode", is: ["regex"] },
      hint: "Only used in regex mode. Use $1 for a capture group.",
    }),
    all: F.toggle("Replace every match", true),
  },
  presets: [
    {
      slug: "find-replace",
      name: "Find & Replace",
      description:
        "Replace text literally or with a regular expression, one match at a time or every match.",
      category: "text",
      keywords: [
        "find and replace",
        "replace text",
        "regex replace",
        "search and replace",
        "substitution",
      ],
      legacySlugs: [],
      copy: {
        example: "the cat sat → the dog sat",
        howTo: [
          "Paste the text, or drop a .txt or .md file into the input pane",
          "Enter what to find and what to put in its place",
          "Switch to a regular expression when a literal match is not enough",
        ],
        faq: [
          {
            q: "Does a dollar sign in the replacement work?",
            a: "Yes in regex mode: $1 inserts a capture group and $& inserts the whole match. Plain mode treats every character literally.",
          },
          {
            q: "Can I delete text instead of replacing it?",
            a: "Yes. Leave the replacement empty and every match is removed.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    find: options["search"] ?? options["find"] ?? "",
    replace: options["replace"] ?? "",
    mode: options["mode"] === "regex" ? "regex" : "plain",
    flags: options["flags"] ?? "gi",
    all: asBoolean(options["all"], true),
  }),
})
