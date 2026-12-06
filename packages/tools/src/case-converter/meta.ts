import { F, defineMeta } from "@liteutils/toolkit"

const MODES = [
  "upper",
  "lower",
  "title",
  "sentence",
  "camel",
  "snake",
  "kebab",
  "constant",
] as const

type Mode = (typeof MODES)[number]

const isMode = (value: string): value is Mode => (MODES as ReadonlyArray<string>).includes(value)

const SAMPLE = "the quiet fox writes a small note"

/**
 * Replaces the legacy `case-converter` page. The mode ids match the old
 * manifest so rule 3 can carry saved recipes over without a lookup table.
 */
export const meta = defineMeta({
  id: "case-converter",
  kind: "compute",
  layout: "split-text",
  icon: "type",
  output: "text",
  accepts: ["text", "markdown"],
  fields: {
    text: F.text("Text", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".txt", ".md"],
      placeholder: "Type or paste text, or drop a .txt or .md file",
    }),
    mode: F.choice(
      "Convert to",
      "title",
      [
        ["upper", "UPPER CASE"],
        ["lower", "lower case"],
        ["title", "Title Case"],
        ["sentence", "Sentence case"],
        ["camel", "camelCase"],
        ["snake", "snake_case"],
        ["kebab", "kebab-case"],
        ["constant", "CONSTANT_CASE"],
      ],
      { control: "chips" },
    ),
  },
  presets: [
    {
      slug: "case-converter",
      name: "Case Converter",
      description:
        "Switch text between upper, lower, title, sentence, camel, snake, kebab and constant case.",
      category: "text",
      keywords: [
        "uppercase",
        "lowercase",
        "title case",
        "camelcase",
        "snake case",
        "case converter",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "the quiet fox → The Quiet Fox",
        howTo: [
          "Paste the text, or drop a .txt or .md file into the input pane",
          "Pick a case; the converted text updates as you choose",
          "Copy the result or save it to the Desk",
        ],
        faq: [
          {
            q: "Which case should I use in code?",
            a: "camelCase suits variables, snake_case suits Python identifiers and constants, and kebab-case suits file names.",
          },
          {
            q: "Does title case leave small words alone?",
            a: "No. Every word is capitalized, so you can adjust the few words you want lower.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => {
    const mode = options["mode"]
    return { mode: mode !== undefined && isMode(mode) ? mode : "title" }
  },
})
