import { F, defineMeta } from "@liteutils/toolkit"

const numberOption = (value: string | undefined, fallback: number): number => {
  if (value === undefined) return fallback
  const parsed = Number.parseFloat(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

const clampCount = (value: number): number => Math.min(100, Math.max(1, Math.trunc(value)))

export const meta = defineMeta({
  id: "uuid-generator",
  kind: "compute",
  layout: "hero",
  icon: "stamp",
  output: "text",
  nondeterministic: true,
  fields: {
    version: F.choice("Version", "v4", [
      ["v4", "v4 — random"],
      ["v7", "v7 — time-ordered"],
    ]),
    count: F.number("How many", 5, { min: 1, max: 100, step: 1 }),
  },
  presets: [
    {
      slug: "uuid-generator",
      name: "UUID Generator",
      description:
        "Generate random v4 or time-ordered v7 UUIDs locally, ready to copy as a list or one per line.",
      category: "developer",
      alsoIn: ["security"],
      keywords: ["uuid generator", "guid generator", "uuid v4", "uuid v7", "unique id"],
      legacySlugs: [],
      copy: {
        example: "5 random v4 UUIDs → 5 unique 36-character identifiers",
        howTo: [
          "Choose v4 for random IDs or v7 for time-ordered IDs",
          "Set how many UUIDs you need",
          "Copy the list into a fixture, database seed or test",
        ],
        faq: [
          {
            q: "Which version should I use?",
            a: "Use v7 for sortable database keys and v4 for a plain random identifier. Both are generated in the browser.",
          },
          {
            q: "Are the UUIDs generated locally?",
            a: "Yes. Every random byte comes from the browser's cryptographic source. Nothing is sent to a server or stored.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    version: options["version"] === "v7" ? "v7" : "v4",
    count: clampCount(numberOption(options["count"], 5)),
  }),
})
