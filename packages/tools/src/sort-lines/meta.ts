import { F, defineMeta } from "@liteutils/toolkit"

const ORDERS = ["alphabetical", "natural", "length", "numeric"] as const
type Order = (typeof ORDERS)[number]

const isOrder = (value: string): value is Order => (ORDERS as ReadonlyArray<string>).includes(value)

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

/**
 * Replaces the legacy `sort-lines` page. Order, direction and ignore-case keep
 * their old ids and defaults, so rule 3 can carry saved recipes over as-is.
 */
export const meta = defineMeta({
  id: "sort-lines",
  kind: "compute",
  layout: "split-text",
  icon: "list",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Lines", "pear\napple\nbanana\ncherry", {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "One line per item, or drop a .txt or .md file",
    }),
    order: F.choice("Sort by", "alphabetical", [
      ["alphabetical", "Alphabetical"],
      ["natural", "Natural"],
      ["length", "Line length"],
      ["numeric", "Numeric"],
    ]),
    direction: F.choice("Direction", "asc", [
      ["asc", "Ascending"],
      ["desc", "Descending"],
    ]),
    ignoreCase: F.toggle("Ignore case", false),
  },
  presets: [
    {
      slug: "sort-lines",
      name: "Sort Lines",
      description:
        "Put lines in alphabetical, natural, length or numeric order, ascending or descending.",
      category: "text",
      keywords: ["sort lines", "alphabetize", "line sorter", "natural sort", "sort text"],
      legacySlugs: [],
      copy: {
        example: "pear, apple, banana → apple, banana, pear",
        howTo: [
          "Paste one item per line, or drop a .txt or .md file",
          "Choose how lines should be compared and which direction to sort",
          "Copy the sorted list or save it to the Desk",
        ],
        faq: [
          {
            q: "What does natural order do?",
            a: "It compares numbers by value, so item 2 comes before item 10 instead of after it.",
          },
          {
            q: "What happens to lines that compare equal?",
            a: "Their original order is kept when sorting ascending; descending reverses that tie order along with the list.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const order = options["order"] ?? ""
    return {
      order: isOrder(order) ? order : "alphabetical",
      direction: options["direction"] === "desc" ? "desc" : "asc",
      ignoreCase: asBoolean(options["ignoreCase"], false),
    }
  },
})
