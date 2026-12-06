import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const booleanOption = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const clampCount = (value: number): number => Math.max(1, Math.trunc(value))

export const meta = defineMeta({
  id: "random-picker",
  kind: "compute",
  layout: "hero",
  icon: "dice",
  output: "text",
  nondeterministic: true,
  fields: {
    items: F.text("Entries", "Alice\nBob\nCara", {
      multiline: true,
      primary: true,
      hint: "One entry per line. Blank lines are ignored. A single comma-separated line also works.",
    }),
    count: F.number("Winners", 1, { min: 1, step: 1 }),
    showOrder: F.toggle("Show the full shuffle", false),
  },
  presets: [
    {
      slug: "random-picker",
      name: "Random Picker",
      description:
        "Pick one or more winners from a list with secure randomness, and optionally show the full shuffle.",
      category: "utilities",
      keywords: [
        "random picker",
        "raffle picker",
        "pick a winner",
        "shuffle list",
        "random choice",
      ],
      featured: true,
      legacySlugs: [],
      copy: {
        example: "Alice, Bob, Cara → one winner, with an optional full shuffle",
        howTo: [
          "Add one entry per line, or paste one comma-separated line",
          "Set how many winners to pick",
          "Turn on the full shuffle to see the complete random order",
        ],
        faq: [
          {
            q: "Is the pick fair?",
            a: "Every position starts in the list once, then a Fisher-Yates shuffle uses the browser's cryptographic random source. No entry is weighted or removed before the draw.",
          },
          {
            q: "Where does the randomness come from?",
            a: "The picker uses the local compute context, which is backed by the browser's crypto random source. Nothing is sent to a server, so there is no draw to audit or replay.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    items: options["items"] ?? "Alice\nBob\nCara",
    count: clampCount(numberOption(options["count"], 1)),
    showOrder: booleanOption(options["showOrder"], false),
  }),
})
