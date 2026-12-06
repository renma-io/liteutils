import { F, defineMeta } from "@liteutils/toolkit"

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `remove-duplicate-lines` page. Both old option ids and
 * their defaults are preserved, so rule 3 and v1 recipe steps keep their
 * behaviour.
 */
export const meta = defineMeta({
  id: "remove-duplicate-lines",
  kind: "compute",
  layout: "split-text",
  icon: "copy",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Lines", "red\nblue\nred\ngreen\nblue\namber", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One line per item, or drop a .txt or .md file",
    }),
    trim: F.toggle("Trim each line", false),
    ignoreCase: F.toggle("Ignore case", false),
  },
  presets: [
    {
      slug: "remove-duplicate-lines",
      name: "Remove Duplicate Lines",
      description:
        "Keep the first copy of each repeated line, optionally trimming spaces or ignoring case.",
      category: "text",
      keywords: [
        "dedupe lines",
        "remove duplicates",
        "unique lines",
        "duplicate lines",
        "deduplicate text",
      ],
      legacySlugs: [],
      copy: {
        example: "red, blue, red → red, blue",
        howTo: [
          "Paste one item per line, or drop a .txt or .md file",
          "Turn on trimming or case-insensitive matching if the lines vary",
          "Copy the deduplicated list or save it to the Desk",
        ],
        faq: [
          {
            q: "Is the original order kept?",
            a: "Yes. The first time a line appears is the copy that stays, and the rest of the list keeps its order.",
          },
          {
            q: "What counts as the same line?",
            a: "By default the whole line must match exactly. Trimming ignores leading and trailing spaces, and ignore case treats upper and lower letters alike.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    trim: asBoolean(options["trim"], false),
    ignoreCase: asBoolean(options["ignoreCase"], false),
  }),
})
