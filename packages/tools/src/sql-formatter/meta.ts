import { F, defineMeta } from "@liteutils/toolkit"

const SAMPLE = [
  "select u.id, u.name, count(o.id) as orders",
  "from users u",
  "left join orders o on o.user_id=u.id",
  "where u.active=true and u.created_at >= '2024-01-01'",
  "group by u.id, u.name",
  "order by orders desc",
  "limit 10;",
].join("\n")

export const meta = defineMeta({
  id: "sql-formatter",
  kind: "compute",
  layout: "split-text",
  icon: "terminal",
  output: "sql",
  accepts: ["text", "markdown", "json", "csv"],
  fields: {
    text: F.text("SQL", SAMPLE, {
      primary: true,
      multiline: true,
      mono: true,
      acceptFiles: [".sql", ".txt"],
      placeholder: "Paste a SQL statement, or drop a .sql file",
    }),
  },
  presets: [
    {
      slug: "sql-formatter",
      name: "SQL Formatter",
      description:
        "Format SQL with clause breaks, indentation and uppercased keywords without running the query.",
      category: "developer",
      keywords: [
        "sql formatter",
        "format query",
        "sql beautifier",
        "sql indentation",
        "readable sql",
      ],
      legacySlugs: [],
      copy: {
        example: "select u.id from users u where u.active=true → indented SELECT and WHERE clauses",
        howTo: [
          "Paste a SQL statement, or drop a .sql file",
          "The formatter breaks clauses and indents nested parts",
          "Copy the formatted query; the text is never executed",
        ],
        faq: [
          {
            q: "Does it execute SQL?",
            a: "Never. It only reads the text and rebuilds it with line breaks and indentation. Nothing is sent to a database.",
          },
          {
            q: "Which dialect is used?",
            a: "The formatter recognises common PostgreSQL, MySQL and SQLite keywords. Strings, quoted identifiers and comments are kept as written.",
          },
        ],
      },
    },
  ],
  legacyOptions: (_options, _legacySlug) => ({}),
})
