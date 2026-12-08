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
    mode: F.choice(
      "Mode",
      "format",
      [
        ["format", "Format"],
        ["minify", "Minify"],
      ],
      { control: "segmented" },
    ),
    keepComments: F.toggle("Keep comments", false, {
      hint: "When off, comments are removed from the minified query.",
      visibleWhen: { field: "mode", is: ["minify"] },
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
    {
      slug: "sql-minifier",
      name: "SQL Minifier",
      description:
        "Collapse a SQL query onto one line and drop comments, without connecting to a database.",
      category: "developer",
      keywords: ["sql minifier", "minify sql", "compress sql", "one line sql", "strip comments"],
      locked: { mode: "minify" },
      copy: {
        example: "SELECT a, b FROM t WHERE a = 1 — on one line",
        howTo: [
          "Paste the query or drop a .sql file",
          "Leave Keep comments off to remove them, or turn it on when the database reads hints",
          "Copy the one-line query; nothing is executed",
        ],
        faq: [
          {
            q: "Is a minified query still valid?",
            a: "The words, strings and quoted identifiers are unchanged. Only runs of whitespace are collapsed, so the query means the same thing to the database.",
          },
          {
            q: "Why keep a comment?",
            a: "Some databases use a comment as an optimizer hint, such as /*+ ... */. Keeping comments is safer for those queries even though the output is longer.",
          },
        ],
      },
    },
  ],
  legacyOptions: (_options, _legacySlug) => ({}),
})
