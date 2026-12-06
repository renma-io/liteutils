import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = JSON.stringify([
  { name: "Ada", age: 36 },
  { name: "Grace", age: 85 },
])

const delimiterOf = (value: string | undefined): "," | ";" | "tab" => {
  if (value === ";" || value === "semicolon") return ";"
  if (value === "tab" || value === "\\t") return "tab"
  return ","
}

export const meta = defineMeta({
  id: "json-to-csv",
  kind: "compute",
  layout: "split-text",
  icon: "table",
  output: "csv",
  accepts: ["json", "csv", "text"],
  fields: {
    text: F.text("JSON", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".json", ".csv", ".txt"],
      placeholder: "Paste a JSON array, or drop a .json file",
    }),
    delimiter: F.choice("CSV delimiter", ",", [
      [",", "Comma"],
      [";", "Semicolon"],
      ["tab", "Tab"],
    ]),
  },
  presets: [
    {
      slug: "json-to-csv",
      name: "JSON to CSV",
      description:
        "Flatten a JSON array into CSV rows, turning nested objects and arrays into dot-path columns.",
      category: "data",
      alsoIn: ["developer"],
      keywords: ["json to csv", "json to sheet", "flatten json", "spreadsheet", "data converter"],
      featured: true,
      legacySlugs: [],
      copy: {
        example: '[{"a":1,"b":2}] → a,b\\n1,2',
        howTo: [
          "Paste a JSON array or drop a .json file into the input pane",
          "Pick the delimiter for the CSV",
          "Copy the CSV or save it to the Desk",
        ],
        faq: [
          {
            q: "How are nested objects handled?",
            a: "They become dot-path columns such as address.city. Arrays use numbered paths such as tags.0 and tags.1.",
          },
          {
            q: "Can I convert a single JSON object?",
            a: "Yes. A lone object is treated as a one-row table; an empty array returns a notice instead of a blank file.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    delimiter: delimiterOf(options["delimiter"]),
  }),
})
