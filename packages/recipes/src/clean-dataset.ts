import { defineRecipe } from "@liteutils/toolkit"

export default defineRecipe({
  slug: "clean-dataset",
  name: "Clean Up a Dataset",
  description: "Trim, deduplicate and normalize a messy CSV, then hand it on as tidy JSON.",
  category: "data",
  keywords: ["clean csv online", "dedupe csv rows", "csv to json"],
  steps: [
    {
      tool: "csv-cleaner",
      values: { delimiter: ",", trim: true, dropEmpty: true, dedupe: true },
    },
    { tool: "csv-to-json", values: { delimiter: ",", inferTypes: true } },
    { tool: "json-formatter", values: { indent: "2", minify: false } },
  ],
  output: { naming: "{name}.json" },
  copy: {
    howTo: [
      "Paste the CSV or drop a .csv file",
      "Clean the rows, then convert them to JSON",
      "Check the formatted JSON and download it",
    ],
    faq: [
      {
        q: "Does it change the original CSV file?",
        a: "No. The recipe works on a copy in this tab; the file you dropped stays untouched on your device.",
      },
      {
        q: "What happens to duplicate rows?",
        a: "The cleaner trims spaces, drops empty rows and removes exact duplicates before the CSV becomes JSON records.",
      },
    ],
  },
})
