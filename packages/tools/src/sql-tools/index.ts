import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { meta } from "./meta.ts"
import {
  buildInClause,
  buildInsert,
  SqlInputError,
  type SqlDialect,
  type SqlSource,
} from "./sql.ts"

type SqlValues = ValuesOf<typeof meta.fields>

const DIALECT_LABELS: Readonly<Record<SqlDialect, string>> = {
  standard: "Standard SQL",
  mysql: "MySQL",
  postgres: "PostgreSQL",
  sqlite: "SQLite",
}

const SOURCE_LABELS: Readonly<Record<SqlSource, string>> = {
  csv: "CSV rows",
  json: "JSON records",
}

const insertResult = (values: SqlValues): Result => {
  const output = buildInsert(values.text, {
    source: values.source as SqlSource,
    table: values.table,
    columns: values.columns,
    header: values.header,
    emptyAsNull: values.emptyAsNull,
    dialect: values.dialect as SqlDialect,
  })
  return {
    primaryText: output.sql,
    blocks: [
      B.code("sql", output.sql, { fileName: "insert.sql" }),
      B.stats([
        ["Rows", String(output.rowCount)],
        ["Columns", String(output.columns.length)],
        ["Source", SOURCE_LABELS[values.source as SqlSource]],
        ["Dialect", DIALECT_LABELS[values.dialect as SqlDialect]],
      ]),
    ],
  }
}

const inResult = (values: SqlValues): Result => {
  const output = buildInClause(values.text, {
    inType: values.inType,
    column: values.column,
    dedupe: values.dedupe,
    dialect: values.dialect as SqlDialect,
  })
  return {
    primaryText: output.sql,
    blocks: [
      B.code("sql", output.sql, { fileName: "in-clause.sql" }),
      B.stats([
        ["Values", String(output.values.length)],
        ["Numbers", String(output.numeric)],
        ["Strings", String(output.quoted)],
        [
          "Mode",
          values.inType === "auto"
            ? "Detected"
            : values.inType === "strings"
              ? "Strings"
              : "Numbers",
        ],
      ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    try {
      return values.mode === "in" ? inResult(values) : insertResult(values)
    } catch (cause) {
      if (cause instanceof SqlInputError) {
        return {
          blocks: [B.notice("error", "Could not build the SQL", cause.message)],
        }
      }
      throw cause
    }
  },
})
