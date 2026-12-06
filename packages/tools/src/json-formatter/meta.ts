import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = '{"name":"Liteutils","tools":12,"local":true}'

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const indentOf = (value: string | undefined): "2" | "4" | "tab" => {
  if (value === "4") return "4"
  if (value === "tab" || value === "\\t") return "tab"
  return "2"
}

export const meta = defineMeta({
  id: "json-formatter",
  kind: "compute",
  layout: "split-text",
  icon: "code",
  output: "json",
  accepts: ["json", "text", "csv"],
  fields: {
    text: F.text("JSON", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".json", ".txt", ".csv"],
      placeholder: "Paste JSON, or drop a .json or .txt file",
    }),
    indent: F.choice("Indentation", "2", [
      ["2", "2 spaces"],
      ["4", "4 spaces"],
      ["tab", "Tab"],
    ]),
    minify: F.toggle("Minify", false),
  },
  presets: [
    {
      slug: "json-formatter",
      name: "JSON Formatter",
      description:
        "Beautify JSON with spaces or tabs, minify it in one click, and get a line and column when it is invalid.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json formatter", "json beautifier", "minify json", "json tidy", "validate json"],
      featured: true,
      legacySlugs: ["json-format"],
      copy: {
        example: '{"a":1} → {\n  "a": 1\n}',
        howTo: [
          "Paste JSON or drop a .json or .txt file into the input pane",
          "Choose spaces, tabs or Minify",
          "Copy the formatted JSON or save it to the Desk",
        ],
        faq: [
          {
            q: "Does it validate while formatting?",
            a: "Yes. Invalid JSON returns a notice with the line and column so you can find the missing comma or quote.",
          },
          {
            q: "Does minifying change the data?",
            a: "No. It removes whitespace only; the keys, values and their order stay the same.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    indent: indentOf(options["indent"]),
    minify: asBoolean(options["minify"], false),
  }),
})
