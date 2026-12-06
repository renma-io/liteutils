import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = ["name,age", "Ada,36", "Grace,85"].join("\n")

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) return fallback
  return value === "true" || value === "on" || value === "1"
}

const delimiterOf = (value: string | undefined): "," | ";" | "tab" => {
  if (value === ";" || value === "semicolon") return ";"
  if (value === "tab" || value === "\\t") return "tab"
  return ","
}

export const meta = defineMeta({
  id: "csv-to-json",
  kind: "compute",
  layout: "split-text",
  icon: "table",
  output: "json",
  accepts: ["csv", "json", "text"],
  fields: {
    text: F.text("CSV rows", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".csv", ".tsv", ".json", ".txt"],
      placeholder: "Paste CSV rows, or drop a .csv or .txt file",
    }),
    delimiter: F.choice("CSV delimiter", ",", [
      [",", "Comma"],
      [";", "Semicolon"],
      ["tab", "Tab"],
    ]),
    inferTypes: F.toggle("Infer numbers and booleans", false, {
      hint: "Leaves values as text when off.",
    }),
  },
  presets: [
    {
      slug: "csv-to-json",
      name: "CSV to JSON",
      description:
        "Turn CSV rows into a JSON array of objects with a header row, quoted fields and optional type inference.",
      category: "data",
      alsoIn: ["developer"],
      keywords: [
        "csv to json",
        "sheet to json",
        "delimited text",
        "json array",
        "data converter",
        "type inference",
      ],
      legacySlugs: [],
      copy: {
        example: 'name,age\\nAda,36 → [{"name":"Ada","age":"36"}]',
        howTo: [
          "Paste CSV rows or drop a .csv file into the input pane",
          "Pick the delimiter; the first row becomes the object keys",
          "Turn on type inference if numbers and booleans should stay typed",
        ],
        faq: [
          {
            q: "How are blank or uneven rows handled?",
            a: "Blank rows are dropped. Short rows get empty strings and extra columns become numbered headers, so every object has the same keys.",
          },
          {
            q: "What does type inference change?",
            a: "With it on, values that look like numbers, true, false or null become JSON types. With it off, every cell stays a string.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    delimiter: delimiterOf(options["delimiter"]),
    inferTypes: asBoolean(options["inferTypes"], false),
  }),
})
