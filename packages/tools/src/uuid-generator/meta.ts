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
    format: F.choice(
      "Format",
      "uuid",
      [
        ["uuid", "UUID"],
        ["nanoid", "Nano ID"],
      ],
      { control: "segmented" },
    ),
    version: F.choice(
      "Version",
      "v4",
      [
        ["v4", "v4 — random"],
        ["v7", "v7 — time-ordered"],
      ],
      { visibleWhen: { field: "format", is: ["uuid"] } },
    ),
    count: F.number("How many", 5, { min: 1, max: 100, step: 1 }),
    length: F.number("Nano ID length", 21, {
      min: 1,
      max: 128,
      step: 1,
      visibleWhen: { field: "format", is: ["nanoid"] },
    }),
    alphabet: F.choice(
      "Alphabet",
      "url",
      [
        ["url", "URL-safe (A–Z, a–z, 0–9, _ and -)"],
        ["alnum", "Letters and digits"],
        ["hex", "Lowercase hexadecimal"],
        ["lower", "Lowercase letters and digits"],
      ],
      {
        control: "select",
        visibleWhen: { field: "format", is: ["nanoid"] },
      },
    ),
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
    {
      slug: "nanoid-generator",
      name: "Nano ID Generator",
      description:
        "Generate short URL-safe Nano IDs with the length and alphabet you choose, entirely in the browser.",
      category: "developer",
      keywords: ["nanoid", "nano id", "short id", "url safe id", "unique id generator"],
      defaults: { format: "nanoid", length: 21, alphabet: "url", count: 5 },
      locked: { format: "nanoid" },
      copy: {
        example: "5 URL-safe Nano IDs, 21 characters each → ready for a database key",
        howTo: [
          "Set how many IDs you need and how long each one should be",
          "Pick an alphabet; URL-safe is the usual choice for links and file names",
          "Copy the list into a seed, a test fixture or a database row",
        ],
        faq: [
          {
            q: "Is a Nano ID a UUID?",
            a: "No. A Nano ID is a random string with the alphabet and length you choose. It has no version or variant fields, so it is shorter but not interchangeable with a UUID column.",
          },
          {
            q: "Are the IDs generated with a secure random source?",
            a: "Yes. Every character comes from the browser's cryptographic random source, and characters are chosen without modulo bias.",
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
