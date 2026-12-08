import { F, defineMeta } from "@liteutils/toolkit"

const DEFAULT_ROWS = 10
const DEFAULT_SEED = "liteutils"

/**
 * One seeded generator serves the three inventory rows. The CSV and JSON
 * presets lock the format; the general Mock Data Generator leaves it visible.
 * The output port is plain text because the format changes by preset, and both
 * formats are text. The seed makes every run reproducible.
 */
export const meta = defineMeta({
  id: "mock-data",
  kind: "compute",
  layout: "form",
  icon: "table",
  output: "text",
  fields: {
    format: F.choice(
      "Format",
      "json",
      [
        ["csv", "CSV"],
        ["json", "JSON"],
      ],
      { control: "segmented" },
    ),
    dataset: F.choice("Dataset", "people", [
      ["people", "People"],
      ["products", "Products"],
      ["orders", "Orders"],
    ]),
    rows: F.number("Rows", DEFAULT_ROWS, {
      min: 1,
      max: 500,
      step: 1,
      hint: "Up to 500 rows per file.",
    }),
    seed: F.text("Seed", DEFAULT_SEED, {
      placeholder: DEFAULT_SEED,
      hint: "The same seed and settings always produce the same rows.",
    }),
    columns: F.text("Columns", "", {
      placeholder: "All columns",
      hint: "Comma-separated names to keep, such as name,email. Unknown names are listed in a notice.",
    }),
  },
  presets: [
    {
      slug: "mock-csv",
      name: "Mock CSV Generator",
      description:
        "Generate a reproducible CSV of people, products or orders with a seed and chosen rows.",
      category: "data",
      keywords: ["mock csv", "fake csv data", "test data generator", "sample csv", "dummy data"],
      locked: { format: "csv" },
      defaults: {
        dataset: "people",
        rows: DEFAULT_ROWS,
        seed: DEFAULT_SEED,
        columns: "",
      },
      copy: {
        example: "people · 10 rows · seed liteutils → a seven-column CSV",
        howTo: [
          "Pick a dataset and the number of rows",
          "Keep the seed for a repeatable file, or change it for a different sample",
          "Copy the CSV or download it",
        ],
        faq: [
          {
            q: "Is any of this real data?",
            a: "No. Names, emails, companies, products and orders are invented from local word lists. The example.com addresses are reserved for documentation and never receive mail.",
          },
          {
            q: "Why do I get the same rows again?",
            a: "The seed controls the generator. Keep the seed to reproduce a fixture, or change one character to get a different set while keeping the same columns and row count.",
          },
          {
            q: "Can I choose columns?",
            a: "Yes. Type a comma-separated list such as name,email and the CSV keeps that order. An unknown name is reported and the remaining known columns are still generated.",
          },
        ],
      },
    },
    {
      slug: "mock-data-generator",
      name: "Mock Data Generator",
      description:
        "Create seeded mock rows as CSV or JSON for a table, test fixture or demo dataset.",
      category: "data",
      keywords: [
        "mock data generator",
        "fake data",
        "test fixtures",
        "sample dataset",
        "dummy rows",
      ],
      defaults: {
        format: "json",
        dataset: "people",
        rows: DEFAULT_ROWS,
        seed: DEFAULT_SEED,
        columns: "",
      },
      copy: {
        example: "orders · 25 rows · seed demo-42 → a JSON array of 25 objects",
        howTo: [
          "Choose CSV or JSON and a dataset",
          "Set the row count and seed",
          "Copy or download the generated file",
        ],
        faq: [
          {
            q: "Which dataset should I start with?",
            a: "People is the familiar fixture for names and addresses; Products suits a shop table; Orders includes a status and a total for workflow tests.",
          },
          {
            q: "Does the generator use my network?",
            a: "No. Everything is generated from a seed and local word lists in this tab, so it works offline and the data never leaves the device.",
          },
          {
            q: "Can I use the data in production?",
            a: "It is fake data for development and demos, not a source of real identities. The emails use example.com and the values are intentionally generic.",
          },
        ],
      },
    },
    {
      slug: "mock-json",
      name: "Mock JSON Generator",
      description:
        "Generate a reproducible JSON array of mock records with a chosen dataset, seed and columns.",
      category: "developer",
      keywords: [
        "mock json",
        "fake json data",
        "json fixture generator",
        "sample json array",
        "test json",
      ],
      locked: { format: "json" },
      defaults: {
        dataset: "people",
        rows: DEFAULT_ROWS,
        seed: DEFAULT_SEED,
        columns: "",
      },
      copy: {
        example: "products · 5 rows · seed api-test → an array of five product objects",
        howTo: [
          "Choose a dataset and row count",
          "Set the seed and optionally limit the columns",
          "Copy the JSON or download it as a .json file",
        ],
        faq: [
          {
            q: "Are numbers strings or numbers?",
            a: "Every value is a string so the shape stays predictable across datasets. Convert price, stock or id in your fixture loader when a test needs numeric types.",
          },
          {
            q: "Is the output valid JSON?",
            a: "Yes. It is a JSON array of objects with one key per selected column. The generator escapes strings through JSON.stringify.",
          },
          {
            q: "Can I get nested objects?",
            a: "No. The rows are flat records, which keeps them easy to paste into a table or a simple API fixture. Nesting would need a schema field this page does not have.",
          },
        ],
      },
    },
  ],
})
