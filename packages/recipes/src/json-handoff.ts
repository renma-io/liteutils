import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "json-handoff",
  name: "JSON Handoff",
  description: "Pretty-print JSON, turn it into a CSV table and trim the rows for a spreadsheet.",
  category: "data",
  keywords: ["json to csv recipe", "format json then export", "clean csv export"],
  steps: [
    { tool: "json-formatter", values: { indent: "2", minify: false } },
    { tool: "json-to-csv", values: { delimiter: "," } },
    {
      tool: "csv-cleaner",
      values: { delimiter: ",", trim: true, dropEmpty: true, dedupe: true },
    },
  ],
  output: { naming: "{name}.csv" },
  copy: {
    howTo: [
      "Paste JSON or drop a .json file",
      "Format it, convert the records to CSV and clean the rows",
      "Download the spreadsheet-ready CSV",
    ],
    faq: [
      {
        q: "Does it work with nested JSON?",
        a: "The converter turns one level of objects into columns; deeply nested values stay as JSON text inside a cell.",
      },
      {
        q: "What if the JSON is an array of records?",
        a: "That is the expected shape. A single object becomes a one-row table, and a nested list becomes a cell with JSON text.",
      },
    ],
  },
})
