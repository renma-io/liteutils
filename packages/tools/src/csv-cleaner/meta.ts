import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  " name , role , city , tags ",
  " Ada Lovelace , Engineer , London , math|writing ",
  " Ada Lovelace , Engineer , London , math|writing ",
  " Grace Hopper , Admiral , New York , compilers ",
].join("\n")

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
  id: "csv-cleaner",
  kind: "compute",
  layout: "split-text",
  icon: "sparkles",
  output: "csv",
  accepts: ["csv", "text"],
  fields: {
    text: F.text("CSV rows", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".csv", ".tsv", ".txt"],
      placeholder: "Paste CSV rows, or drop a .csv or .txt file",
    }),
    delimiter: F.choice("CSV delimiter", ",", [
      [",", "Comma"],
      [";", "Semicolon"],
      ["tab", "Tab"],
    ]),
    trim: F.toggle("Trim whitespace", true),
    dropEmpty: F.toggle("Drop empty rows", true),
    dedupe: F.toggle("Dedupe rows", true),
    rename: F.text("Rename columns", "", {
      hint: "Comma-separated new headers, in order. Leave blank to keep the originals.",
    }),
    splitColumns: F.text("Columns to split", "", {
      hint: "Comma-separated header names.",
    }),
    splitDelimiter: F.text("Split on", "|", {
      hint: "The delimiter inside the selected columns.",
    }),
  },
  presets: [
    {
      slug: "csv-cleaner",
      name: "CSV Cleaner",
      description:
        "Trim cells, drop blank or duplicate rows, rename headers and split columns in a CSV, with a cleaned copy.",
      category: "data",
      keywords: ["csv cleaner", "clean csv", "dedupe rows", "trim cells", "split columns"],
      legacySlugs: [],
      copy: {
        example: '" Ada " → "Ada"; duplicate rows removed; tags split into two columns',
        howTo: [
          "Paste the CSV rows or drop a .csv file",
          "Turn trimming, empty-row dropping and dedupe on or off",
          "Rename headers or split a column, then copy the cleaned CSV",
        ],
        faq: [
          {
            q: "Does it change my original file?",
            a: "No. The page works on a copy in this tab. Copy or download the cleaned CSV when it looks right.",
          },
          {
            q: "How are duplicated rows matched?",
            a: "After trimming and splitting, two rows count as duplicates when every cell matches exactly, including case. Turn dedupe off to keep them.",
          },
        ],
      },
    },
  ],
  legacyOptions: (options, _legacySlug) => ({
    delimiter: delimiterOf(options["delimiter"]),
    trim: asBoolean(options["trim"], true),
    dropEmpty: asBoolean(options["dropEmpty"], true),
    dedupe: asBoolean(options["dedupe"], true),
    rename: options["rename"] ?? "",
    splitColumns: options["splitColumns"] ?? "",
    splitDelimiter: options["splitDelimiter"] ?? "|",
  }),
})
