import { F, defineMeta } from "@liteutils/toolkit"

const CSV_SAMPLE = [
  "name,role,score",
  "Ada Lovelace,Engineer,98",
  "Grace Hopper,Admiral,95",
  "Alan Turing,Researcher,92",
].join("\n")

const JSON_SAMPLE = JSON.stringify(
  [
    { name: "Ada Lovelace", role: "Engineer", score: 98, active: true },
    { name: "Grace Hopper", role: "Admiral", score: 95, active: true },
    { name: "Alan Turing", role: "Researcher", score: 92, active: false },
  ],
  null,
  2,
)

const IN_SAMPLE = '"Ada Lovelace", "Grace Hopper", 42'

/**
 * One compute implementation for the four SQL helpers. Insert presets share
 * the table, columns, header and dialect fields; the IN Clause preset locks
 * `mode` and exposes the value-list options instead.
 */
export const meta = defineMeta({
  id: "sql-tools",
  kind: "compute",
  layout: "split-text",
  icon: "table",
  output: "sql",
  accepts: ["csv", "json", "text"],
  fields: {
    text: F.text("Source data", CSV_SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".csv", ".tsv", ".txt", ".json"],
      placeholder: "Paste CSV rows, JSON records, or a list of values",
    }),
    mode: F.choice(
      "Mode",
      "insert",
      [
        ["insert", "INSERT"],
        ["in", "IN list"],
      ],
      { control: "segmented" },
    ),
    source: F.choice(
      "Source",
      "csv",
      [
        ["csv", "CSV rows"],
        ["json", "JSON records"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["insert"] } },
    ),
    table: F.text("Table", "people", {
      visibleWhen: { field: "mode", is: ["insert"] },
      hint: "A schema-qualified name such as public.people is quoted part by part.",
    }),
    columns: F.text("Columns", "", {
      visibleWhen: { field: "mode", is: ["insert"] },
      hint: "Comma-separated. Leave blank to use the CSV header or the JSON keys.",
    }),
    header: F.toggle("First CSV row is a header", true, {
      visibleWhen: { field: "mode", is: ["insert"] },
      hint: "Only used for CSV rows when Columns is blank.",
    }),
    dialect: F.choice(
      "SQL dialect",
      "standard",
      [
        ["standard", "Standard SQL"],
        ["mysql", "MySQL"],
        ["postgres", "PostgreSQL"],
        ["sqlite", "SQLite"],
      ],
      { control: "select", visibleWhen: { field: "mode", is: ["insert"] } },
    ),
    emptyAsNull: F.toggle("Empty values become NULL", true, {
      visibleWhen: { field: "mode", is: ["insert"] },
    }),
    inType: F.choice(
      "Value type",
      "auto",
      [
        ["auto", "Detect"],
        ["strings", "Strings"],
        ["numbers", "Numbers"],
      ],
      { control: "segmented", visibleWhen: { field: "mode", is: ["in"] } },
    ),
    column: F.text("Column", "", {
      visibleWhen: { field: "mode", is: ["in"] },
      hint: "Optional. With a column the result reads WHERE status IN (…).",
    }),
    dedupe: F.toggle("Remove duplicate values", true, {
      visibleWhen: { field: "mode", is: ["in"] },
    }),
  },
  presets: [
    {
      slug: "csv-to-sql",
      name: "CSV to SQL INSERT",
      description:
        "Turn CSV rows into quoted SQL INSERT statements, with the header as the column list.",
      category: "data",
      alsoIn: [],
      keywords: ["csv to sql", "csv insert", "sql insert generator", "csv to database"],
      defaults: {
        text: CSV_SAMPLE,
        mode: "insert",
        source: "csv",
        table: "people",
        columns: "",
        header: true,
        dialect: "standard",
        emptyAsNull: true,
      },
      locked: { mode: "insert", source: "csv" },
      copy: {
        example: 'name,score → INSERT INTO "people" ("name", "score") VALUES (\'Ada\', \'98\');',
        howTo: [
          "Paste CSV rows or drop a .csv file",
          "Name the table and, if needed, the SQL dialect",
          "Copy the generated INSERT statements",
        ],
        faq: [
          {
            q: "Why are numbers quoted?",
            a: "CSV cells have no types, so every value is written as a string. Use the JSON source when you need real numbers, booleans and NULL values.",
          },
          {
            q: "What happens to empty cells?",
            a: "With Empty values become NULL on, an empty cell becomes NULL. Turn it off to insert an empty string instead.",
          },
        ],
      },
    },
    {
      slug: "json-to-sql",
      name: "JSON to SQL INSERT",
      description:
        "Turn an array of JSON records into INSERT statements that keep numbers, booleans and nulls.",
      category: "data",
      alsoIn: [],
      keywords: ["json to sql", "json insert", "json to database", "sql insert from json"],
      defaults: {
        text: JSON_SAMPLE,
        mode: "insert",
        source: "json",
        table: "people",
        columns: "",
        dialect: "standard",
        emptyAsNull: true,
      },
      locked: { mode: "insert", source: "json" },
      copy: {
        example: '[{ "score": 98, "active": true }] → VALUES (98, TRUE)',
        howTo: [
          "Paste an array of JSON objects or drop a .json file",
          "Name the table and choose a dialect",
          "Copy the INSERT statements",
        ],
        faq: [
          {
            q: "Which keys become columns?",
            a: "The union of every object's keys, in first-seen order. A record that lacks a key receives NULL.",
          },
          {
            q: "How are nested objects handled?",
            a: "Nested objects and arrays are serialized as JSON text inside a quoted string, so the database receives the whole value rather than a silent truncation.",
          },
        ],
      },
    },
    {
      slug: "sql-in-clause",
      name: "SQL IN Clause Generator",
      description:
        "Turn a list of values into a quoted SQL IN clause, with optional deduplication and column prefix.",
      category: "developer",
      alsoIn: [],
      keywords: ["sql in clause", "in list generator", "sql values list", "where in"],
      defaults: {
        text: IN_SAMPLE,
        mode: "in",
        inType: "auto",
        column: "",
        dedupe: true,
      },
      locked: { mode: "in" },
      copy: {
        example: "\"Ada\", 42 → IN ('Ada', 42)",
        howTo: [
          "Paste values separated by commas or lines",
          "Choose Detect, Strings or Numbers",
          "Optionally name a column and copy the IN clause",
        ],
        faq: [
          {
            q: "Why are some values unquoted?",
            a: "Detect leaves a value unquoted only when it is a valid number. Choose Strings to quote every value, or Numbers to reject anything that is not numeric.",
          },
          {
            q: "Does it add a semicolon?",
            a: "No. The result is a fragment for a WHERE clause, so it can be placed inside a longer statement without ending it.",
          },
        ],
      },
    },
    {
      slug: "sql-insert-generator",
      name: "SQL INSERT Generator",
      description:
        "Build INSERT statements from CSV rows or JSON records with a table name and SQL dialect.",
      category: "developer",
      alsoIn: [],
      keywords: ["sql insert generator", "insert statement", "generate sql", "sql writer"],
      defaults: {
        text: CSV_SAMPLE,
        mode: "insert",
        source: "csv",
        table: "people",
        columns: "",
        header: true,
        dialect: "standard",
        emptyAsNull: true,
      },
      locked: { mode: "insert" },
      copy: {
        example: "people + CSV rows → one INSERT per row",
        howTo: [
          "Paste CSV rows or JSON records",
          "Pick the source, table, columns and dialect",
          "Copy the generated statements into your database client",
        ],
        faq: [
          {
            q: "Is the output one statement or many?",
            a: "One INSERT per data row. That keeps each statement small and makes it easy to skip or edit a single row.",
          },
          {
            q: "Can I control the column order?",
            a: "Yes. Put a comma-separated column list in Columns and the values follow that order; the CSV header is then skipped but not read.",
          },
        ],
      },
    },
  ],
})
