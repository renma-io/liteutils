import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = "Crème brûlée at Café, 2026!"

export const meta = defineMeta({
  id: "slug-generator",
  kind: "compute",
  layout: "split-text",
  icon: "link",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Title or phrase", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste a title, or drop a .txt or .md file",
    }),
    separator: F.choice("Separator", "-", [
      ["-", "Hyphen"],
      ["_", "Underscore"],
    ]),
  },
  presets: [
    {
      slug: "slug-generator",
      name: "Slug Generator",
      description:
        "Turn a title or phrase into a clean URL slug, folding accents and choosing a hyphen or underscore.",
      category: "developer",
      keywords: ["slug generator", "url slug", "slugify", "permalink", "clean url"],
      legacySlugs: [],
      copy: {
        example: "Crème brûlée at Café, 2026! → creme-brulee-at-cafe-2026",
        howTo: [
          "Paste the title or phrase, or drop a text file",
          "Choose a hyphen or underscore separator",
          "Copy the slug into your URL or file name",
        ],
        faq: [
          {
            q: "Does it handle accents?",
            a: "Yes. Common accented letters are folded to their ASCII form, so crème becomes creme instead of being dropped.",
          },
          {
            q: "What happens to ampersands and punctuation?",
            a: "An ampersand becomes the word and, apostrophes are removed, and other punctuation separates words. Runs of separators collapse to one.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    separator: options["separator"] === "_" ? "_" : "-",
  }),
})
