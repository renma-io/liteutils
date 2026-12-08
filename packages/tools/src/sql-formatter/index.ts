import { B, defineCompute } from "@liteutils/toolkit"
import { meta } from "./meta.ts"

type SqlTokenKind = "word" | "string" | "quoted" | "number" | "comment" | "punct" | "operator"

interface SqlToken {
  readonly kind: SqlTokenKind
  readonly value: string
}

const SQL_KEYWORDS = new Set([
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP",
  "BY",
  "ORDER",
  "HAVING",
  "LIMIT",
  "OFFSET",
  "INSERT",
  "INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE",
  "RETURNING",
  "JOIN",
  "LEFT",
  "RIGHT",
  "FULL",
  "INNER",
  "OUTER",
  "CROSS",
  "ON",
  "AND",
  "OR",
  "NOT",
  "UNION",
  "ALL",
  "DISTINCT",
  "AS",
  "ASC",
  "DESC",
  "NULLS",
  "FIRST",
  "LAST",
  "CASE",
  "WHEN",
  "THEN",
  "ELSE",
  "END",
  "WITH",
  "RECURSIVE",
  "CREATE",
  "TABLE",
  "VIEW",
  "INDEX",
  "DROP",
  "ALTER",
  "ADD",
  "COLUMN",
  "PRIMARY",
  "KEY",
  "FOREIGN",
  "REFERENCES",
  "DEFAULT",
  "CONSTRAINT",
  "UNIQUE",
  "CHECK",
  "BEGIN",
  "COMMIT",
  "ROLLBACK",
  "TRANSACTION",
  "IF",
  "EXISTS",
  "IN",
  "IS",
  "LIKE",
  "BETWEEN",
  "TRUE",
  "FALSE",
  "NULL",
  "CAST",
  "COALESCE",
  "USING",
  "EXPLAIN",
  "ANALYZE",
  "TRUNCATE",
  "REPLACE",
  "CONFLICT",
  "DO",
  "NOTHING",
  "RETURNING",
  "OVER",
  "PARTITION",
  "WINDOW",
  "FETCH",
  "NEXT",
  "ROWS",
  "ONLY",
])

const SQL_CLAUSES = new Set([
  "SELECT",
  "FROM",
  "WHERE",
  "GROUP BY",
  "ORDER BY",
  "HAVING",
  "LIMIT",
  "OFFSET",
  "INSERT INTO",
  "VALUES",
  "UPDATE",
  "SET",
  "DELETE FROM",
  "RETURNING",
  "UNION",
  "UNION ALL",
  "EXCEPT",
  "INTERSECT",
  "LEFT JOIN",
  "RIGHT JOIN",
  "FULL JOIN",
  "INNER JOIN",
  "CROSS JOIN",
  "LEFT OUTER JOIN",
  "RIGHT OUTER JOIN",
  "FULL OUTER JOIN",
  "ON",
  "WITH",
])

const SQL_PHRASES: ReadonlyArray<ReadonlyArray<string>> = [
  ["LEFT", "OUTER", "JOIN"],
  ["RIGHT", "OUTER", "JOIN"],
  ["FULL", "OUTER", "JOIN"],
  ["LEFT", "JOIN"],
  ["RIGHT", "JOIN"],
  ["FULL", "JOIN"],
  ["INNER", "JOIN"],
  ["CROSS", "JOIN"],
  ["OUTER", "JOIN"],
  ["GROUP", "BY"],
  ["ORDER", "BY"],
  ["PARTITION", "BY"],
  ["INSERT", "INTO"],
  ["DELETE", "FROM"],
  ["UNION", "ALL"],
]

const tokenizeSql = (source: string): Array<SqlToken> => {
  const tokens: Array<SqlToken> = []
  let index = 0
  const isWordStart = (character: string): boolean => /[A-Za-z_@#:$]/.test(character)
  const isWordPart = (character: string): boolean => /[A-Za-z0-9_$#@]/.test(character)

  while (index < source.length) {
    const character = source[index] ?? ""
    if (/\s/.test(character)) {
      index += 1
      continue
    }
    if (character === "-" && source[index + 1] === "-") {
      const end = source.indexOf("\n", index)
      tokens.push({ kind: "comment", value: source.slice(index, end === -1 ? undefined : end) })
      index = end === -1 ? source.length : end
      continue
    }
    if (character === "/" && source[index + 1] === "*") {
      const end = source.indexOf("*/", index + 2)
      const stop = end === -1 ? source.length : end + 2
      tokens.push({ kind: "comment", value: source.slice(index, stop) })
      index = stop
      continue
    }
    if (character === "'" || character === '"' || character === "`") {
      const quote = character
      let value = quote
      index += 1
      while (index < source.length) {
        const current = source[index] ?? ""
        value += current
        index += 1
        if (current === quote) {
          if (source[index] === quote) {
            value += quote
            index += 1
          } else {
            break
          }
        }
      }
      tokens.push({ kind: quote === "'" ? "string" : "quoted", value })
      continue
    }
    if (character === "[") {
      const end = source.indexOf("]", index + 1)
      const stop = end === -1 ? source.length : end + 1
      tokens.push({ kind: "quoted", value: source.slice(index, stop) })
      index = stop
      continue
    }
    if (character === ":" && source[index + 1] === ":") {
      tokens.push({ kind: "operator", value: "::" })
      index += 2
      continue
    }
    if (/[0-9]/.test(character) || (character === "." && /[0-9]/.test(source[index + 1] ?? ""))) {
      const match = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(source.slice(index))
      const value = match?.[0] ?? character
      tokens.push({ kind: "number", value })
      index += value.length
      continue
    }
    if (isWordStart(character)) {
      let end = index + 1
      while (end < source.length && isWordPart(source[end] ?? "")) end += 1
      tokens.push({ kind: "word", value: source.slice(index, end) })
      index = end
      continue
    }
    const triple = source.slice(index, index + 3)
    const double = source.slice(index, index + 2)
    if (triple === "->>") {
      tokens.push({ kind: "operator", value: triple })
      index += 3
      continue
    }
    if (["<>", "!=", "<=", ">=", "::", "||", "->"].includes(double)) {
      tokens.push({ kind: "operator", value: double })
      index += 2
      continue
    }
    if ("=<>+-*/%".includes(character)) {
      tokens.push({ kind: "operator", value: character })
      index += 1
      continue
    }
    tokens.push({ kind: "punct", value: character })
    index += 1
  }
  return tokens
}

const collapseSqlPhrases = (tokens: ReadonlyArray<SqlToken>): Array<SqlToken> => {
  const collapsed: Array<SqlToken> = []
  let index = 0
  while (index < tokens.length) {
    let matched = false
    for (const phrase of SQL_PHRASES) {
      if (index + phrase.length > tokens.length) continue
      let same = true
      for (let offset = 0; offset < phrase.length; offset += 1) {
        const token = tokens[index + offset]
        const expected = phrase[offset]
        if (
          token === undefined ||
          expected === undefined ||
          token.kind !== "word" ||
          token.value.toUpperCase() !== expected
        ) {
          same = false
          break
        }
      }
      if (!same) continue
      collapsed.push({ kind: "word", value: phrase.join(" ") })
      index += phrase.length
      matched = true
      break
    }
    if (matched) continue
    const token = tokens[index]
    if (token !== undefined) collapsed.push(token)
    index += 1
  }
  return collapsed
}

interface SqlParenFrame {
  subquery: boolean
  readonly clause: string
  readonly clauseIndent: number
  readonly clauseDepth: number
}

class SqlWriter {
  private readonly lines: Array<string> = []
  private current = ""
  private indent = 0

  public hasContent(): boolean {
    return this.current.trim().length > 0
  }

  public write(value: string, spaceBefore = true): void {
    if (this.current.length === 0) this.current = " ".repeat(this.indent)
    if (this.current.trim().length > 0 && spaceBefore && !this.current.endsWith(" ")) {
      this.current += " "
    }
    this.current += value
  }

  public raw(value: string): void {
    if (this.current.length === 0) this.current = " ".repeat(this.indent)
    this.current += value
  }

  public newline(indent = this.indent): void {
    const clean = this.current.trimEnd()
    if (clean.trim().length > 0) this.lines.push(clean)
    this.current = ""
    this.indent = indent
  }

  public finish(): string {
    this.newline(0)
    return this.lines.join("\n")
  }
}

const formatSql = (source: string): string => {
  const tokens = collapseSqlPhrases(tokenizeSql(source))
  if (tokens.length === 0) return ""
  const writer = new SqlWriter()
  const parenStack: Array<SqlParenFrame> = []
  let clause = ""
  let clauseIndent = 0
  let clauseDepth = 0
  let previous: SqlToken | null = null

  const baseIndent = (): number => parenStack.length * 2

  const startClause = (text: string, breakAfter: boolean): void => {
    const base = baseIndent()
    writer.newline(base)
    writer.write(text, false)
    clauseDepth = parenStack.length
    if (breakAfter) {
      writer.newline(base + 2)
      clauseIndent = base + 2
    }
  }

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index]
    if (token === undefined) continue

    if (token.kind === "comment") {
      if (token.value.startsWith("--")) {
        writer.newline(clauseIndent)
        writer.write(token.value, false)
        writer.newline(clauseIndent)
      } else {
        writer.write(token.value, true)
      }
      previous = token
      continue
    }

    if (token.kind === "word") {
      const upper = token.value.toUpperCase()
      if (SQL_CLAUSES.has(upper)) {
        if (upper === "SELECT") {
          const base = baseIndent()
          writer.newline(base)
          writer.write("SELECT", false)
          const modifier = tokens[index + 1]
          if (
            modifier !== undefined &&
            modifier.kind === "word" &&
            ["DISTINCT", "ALL"].includes(modifier.value.toUpperCase())
          ) {
            writer.write(modifier.value.toUpperCase())
            index += 1
          }
          writer.newline(base + 2)
          clause = "select"
          clauseIndent = base + 2
          clauseDepth = parenStack.length
          if (parenStack.length > 0) {
            const frame = parenStack[parenStack.length - 1]
            if (frame !== undefined) frame.subquery = true
          }
        } else if (
          upper === "FROM" ||
          upper === "WHERE" ||
          upper === "HAVING" ||
          upper === "GROUP BY" ||
          upper === "ORDER BY" ||
          upper === "RETURNING" ||
          upper === "SET" ||
          upper === "VALUES"
        ) {
          startClause(upper, true)
          clause = upper.toLowerCase()
        } else if (upper === "LIMIT" || upper === "OFFSET") {
          startClause(upper, false)
          clause = upper.toLowerCase()
          clauseIndent = 2
        } else if (upper === "INSERT INTO" || upper === "UPDATE" || upper === "DELETE FROM") {
          startClause(upper, false)
          clause = upper.toLowerCase()
          clauseIndent = 2
        } else if (upper === "WITH") {
          startClause(upper, false)
          clause = "with"
          clauseIndent = 2
        } else if (upper.endsWith("JOIN")) {
          writer.newline(baseIndent() + 2)
          writer.write(upper, false)
          clause = "join"
          clauseIndent = baseIndent() + 2
          clauseDepth = parenStack.length
        } else if (upper === "ON") {
          writer.newline(baseIndent() + 4)
          writer.write("ON", false)
          clause = "on"
          clauseIndent = baseIndent() + 4
          clauseDepth = parenStack.length
        } else {
          writer.newline(baseIndent())
          writer.write(upper, false)
          writer.newline(baseIndent())
          clause = ""
          clauseIndent = baseIndent()
          clauseDepth = parenStack.length
        }
      } else if (upper === "AND" || upper === "OR") {
        if (clause !== "select" && clause !== "values" && clause !== "insert into") {
          writer.newline(clause === "on" ? baseIndent() + 4 : baseIndent() + 2)
          writer.write(upper, false)
        } else {
          writer.write(upper, true)
        }
      } else {
        const word = SQL_KEYWORDS.has(upper) ? upper : token.value
        const noSpace =
          previous !== null &&
          (previous.value === "(" || previous.value === "." || previous.value === "::")
        writer.write(word, !noSpace)
      }
      previous = token
      continue
    }

    if (token.kind === "string" || token.kind === "quoted" || token.kind === "number") {
      const noSpace =
        previous !== null &&
        (previous.value === "(" || previous.value === "." || previous.value === "::")
      writer.write(token.value, !noSpace)
      previous = token
      continue
    }

    if (token.kind === "operator") {
      if (token.value === "::") {
        writer.raw("::")
      } else if (
        token.value === "*" &&
        (previous === null || previous.value === "(" || previous.value === ".")
      ) {
        writer.raw("*")
      } else {
        writer.write(token.value, previous !== null && previous.value !== "(")
      }
      previous = token
      continue
    }

    switch (token.value) {
      case ",": {
        writer.raw(",")
        const breakAfterComma = [
          "select",
          "from",
          "set",
          "values",
          "group by",
          "order by",
          "returning",
        ].includes(clause)
        if (breakAfterComma && parenStack.length === clauseDepth) writer.newline(clauseIndent)
        break
      }
      case ";":
        writer.raw(";")
        writer.newline(0)
        clause = ""
        clauseIndent = 0
        break
      case ".":
        writer.raw(".")
        break
      case "(": {
        const previousWord = previous?.kind === "word" ? previous.value.toUpperCase() : ""
        const needsSpace =
          previous !== null &&
          previous.kind === "word" &&
          [
            "IN",
            "VALUES",
            "EXISTS",
            "ON",
            "AND",
            "OR",
            "NOT",
            "AS",
            "FROM",
            "WHERE",
            "SELECT",
            "USING",
          ].includes(previousWord)
        if (previous !== null && previous.value !== "(" && previous.value !== ".") {
          writer.write("(", needsSpace)
        } else {
          writer.raw("(")
        }
        parenStack.push({ subquery: false, clause, clauseIndent, clauseDepth })
        break
      }
      case ")": {
        const frame = parenStack.pop()
        if (frame?.subquery === true) {
          writer.newline(2 * (parenStack.length + 1))
          writer.raw(")")
          clause = frame.clause
          clauseIndent = frame.clauseIndent
          clauseDepth = frame.clauseDepth
        } else {
          writer.raw(")")
        }
        break
      }
      default:
        writer.write(token.value, true)
        break
    }
    previous = token
  }
  return writer.finish()
}

/** Collapse a query to one line. Kept line comments end with a newline so they cannot swallow the rest. */
export const minifySql = (source: string, keepComments = false): string => {
  const tokens = tokenizeSql(source)
  let output = ""
  let previous: SqlToken | undefined
  const add = (value: string, spaceBefore: boolean): void => {
    if (output.length === 0) output = value
    else if (output.endsWith("\n")) output += value
    else output += (spaceBefore ? " " : "") + value
  }

  for (const token of tokens) {
    if (token.kind === "comment") {
      if (!keepComments) continue
      add(token.value, true)
      if (token.value.startsWith("--")) output += "\n"
      previous = token
      continue
    }
    const noSpaceBefore = [",", ")", ";", "."].includes(token.value)
    const noSpaceAfterPrevious =
      previous !== undefined && ["(", ".", "::"].includes(previous.value)
    add(token.value, !(noSpaceBefore || noSpaceAfterPrevious))
    previous = token
  }
  return output.trim()
}

export default defineCompute(meta, {
  compute: (values) => {
    if (values.mode === "minify") {
      const minified = minifySql(values.text, values.keepComments)
      if (minified.length === 0) {
        return { blocks: [B.notice("error", "Paste a SQL statement first.")] }
      }
      const comments = tokenizeSql(values.text).filter((token) => token.kind === "comment").length
      return {
        primaryText: minified,
        blocks: [
          B.code("sql", minified, { fileName: "query.min.sql" }),
          B.stats([
            ["Characters", String(minified.length)],
            ["Whitespace saved", String(Math.max(0, values.text.length - minified.length))],
            [
              "Comments",
              comments === 0
                ? "None found"
                : values.keepComments
                  ? `${comments} kept`
                  : `${comments} removed`,
            ],
          ]),
        ],
      }
    }

    const formatted = formatSql(values.text)
    if (formatted.length === 0) {
      return { blocks: [B.notice("error", "Paste a SQL statement first.")] }
    }
    return {
      primaryText: formatted,
      blocks: [
        B.code("sql", formatted, { fileName: "query.sql" }),
        B.stats([
          ["Lines", String(formatted.split("\n").length)],
          ["Characters", String(formatted.length)],
        ]),
      ],
    }
  },
})
