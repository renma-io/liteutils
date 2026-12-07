import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "docs-to-json",
  name: "Docs to JSON",
  description:
    "Normalize a delimited export, remove duplicate rows and finish with sorted, indented JSON.",
  category: "data",
  keywords: ["csv to json recipe", "clean csv json", "tsv to json", "documents to json"],
  steps: [
    {
      tool: "csv-delimiter-converter",
      values: { from: "auto", to: "comma", quote: "minimal", lineEnding: "lf" },
    },
    {
      tool: "csv-studio",
      values: {
        delimiter: ",",
        operation: "dedupe",
        trim: true,
        keyColumns: "",
        keepRow: "first",
        matchCase: true,
      },
    },
    { tool: "csv-to-json", values: { delimiter: ",", inferTypes: true } },
    { tool: "json-sort-keys", values: { indent: "2" } },
  ],
  output: { naming: "{name}.json" },
  copy: {
    howTo: [
      "Paste a CSV or TSV export, or drop a delimited text file",
      "The first step normalizes the delimiter and the second removes duplicate rows",
      "The bridge step makes JSON records and the last step sorts their keys",
      "Download the shaped JSON file",
    ],
    faq: [
      {
        q: "Why does the middle step use CSV to JSON?",
        a: "CSV Studio cleans and returns CSV rows, while JSON Sort Keys expects JSON. The CSV to JSON step is the bridge that keeps both tools on their own formats instead of guessing.",
      },
      {
        q: "What happens to duplicate rows?",
        a: "Exact duplicate rows are removed before conversion, so the JSON array contains one record per unique row. Blank lines are ignored by the CSV reader.",
      },
      {
        q: "Can I start from a tab-separated file?",
        a: "Yes. The first step detects the source delimiter, and the bridge reads the normalized comma form. The output is always sorted, indented JSON.",
      },
    ],
  },
})
