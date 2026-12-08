import { CsvParseError, isRecord, parseDelimited, parseJson } from "../_shared/json.ts"

export type SqlDialect = "standard" | "mysql" | "postgres" | "sqlite"
export type SqlSource = "csv" | "json"
export type InValueType = "auto" | "strings" | "numbers"

export class SqlInputError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "SqlInputError"
  }
}

const fail = (message: string): never => {
  throw new SqlInputError(message)
}

const quoteCharacter = (dialect: SqlDialect): string => (dialect === "mysql" ? "`" : '"')

const quotePart = (part: string, dialect: SqlDialect): string => {
  const character = quoteCharacter(dialect)
  return `${character}${part.replaceAll(character, `${character}${character}`)}${character}`
}

export const quoteColumn = (name: string, dialect: SqlDialect): string =>
  quotePart(name.trim(), dialect)

export const quoteIdentifier = (name: string, dialect: SqlDialect): string => {
  const parts = name
    .trim()
    .split(".")
    .map((part) => part.trim())
  if (parts.length === 0 || parts.some((part) => part.length === 0)) {
    fail("The table name has an empty part. Use a name such as people or public.people.")
  }
  return parts.map((part) => quotePart(part, dialect)).join(".")
}

export const sqlString = (value: string, dialect: SqlDialect): string => {
  const escaped =
    dialect === "mysql"
      ? value.replaceAll("\\", "\\\\").replaceAll("'", "''")
      : value.replaceAll("'", "''")
  return `'${escaped}'`
}

const sqlLiteral = (value: unknown, dialect: SqlDialect): string => {
  if (value === null || value === undefined) return "NULL"
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return fail("A JSON number is outside the finite range.")
    return String(value)
  }
  if (typeof value === "boolean") {
    if (dialect === "sqlite") return value ? "1" : "0"
    return value ? "TRUE" : "FALSE"
  }
  if (typeof value === "string") return sqlString(value, dialect)
  if (typeof value === "object") {
    const json = JSON.stringify(value)
    return json === undefined ? "NULL" : sqlString(json, dialect)
  }
  if (typeof value === "bigint") return String(value)
  return "NULL"
}

/** Count unquoted delimiter candidates on the first non-empty line. */
export const detectDelimiter = (source: string): string => {
  const firstLine =
    source
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ""
  const counts = new Map<string, number>([
    [",", 0],
    ["\t", 0],
    [";", 0],
    ["|", 0],
  ])
  let quoted = false
  for (let index = 0; index < firstLine.length; index += 1) {
    const character = firstLine[index] ?? ""
    if (character === '"') {
      if (quoted && firstLine[index + 1] === '"') {
        index += 1
        continue
      }
      quoted = !quoted
      continue
    }
    if (quoted) continue
    if (counts.has(character)) counts.set(character, (counts.get(character) ?? 0) + 1)
  }
  let best = ","
  let bestCount = 0
  for (const [delimiter, count] of counts) {
    if (count > bestCount) {
      best = delimiter
      bestCount = count
    }
  }
  return best
}

const parseRows = (source: string, delimiter: string): Array<Array<string>> => {
  try {
    return parseDelimited(source, delimiter)
  } catch (cause) {
    return fail(
      cause instanceof CsvParseError
        ? cause.message
        : "The rows could not be read. Check the quoted fields and try again.",
    )
  }
}

const trimTrailingBlankRows = (
  rows: Array<Array<string>>,
): ReadonlyArray<ReadonlyArray<string>> => {
  while (rows.length > 0) {
    const last = rows[rows.length - 1]
    if (last !== undefined && last.every((cell) => cell.trim().length === 0)) rows.pop()
    else break
  }
  return rows
}

const parseColumnList = (value: string): ReadonlyArray<string> | undefined => {
  if (value.trim().length === 0) return undefined
  const columns = value.split(",").map((column) => column.trim())
  if (columns.some((column) => column.length === 0)) {
    fail("The column list contains an empty name. Remove the extra comma.")
  }
  const seen = new Set<string>()
  for (const column of columns) {
    if (seen.has(column)) fail(`The column “${column}” is listed twice.`)
    seen.add(column)
  }
  return columns
}

const csvRows = (
  text: string,
  columnsValue: string,
  header: boolean,
  emptyAsNull: boolean,
): {
  readonly columns: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<unknown>>
} => {
  if (text.trim().length === 0) fail("Paste CSV rows first.")
  const parsed = trimTrailingBlankRows([...parseRows(text, detectDelimiter(text))])
  if (parsed.length === 0) fail("No CSV rows were found in this text.")
  const explicit = parseColumnList(columnsValue)
  const first = parsed[0] ?? []
  const columns =
    explicit ??
    (header
      ? first.map((cell, index) => cell.trim() || `column_${index + 1}`)
      : first.map((_, index) => `column_${index + 1}`))
  if (columns.length === 0) fail("The CSV has no columns.")
  const data = header ? parsed.slice(1) : parsed
  if (data.length === 0) fail("The CSV has a header but no data rows.")
  if (data.length > 10_000)
    fail("That is more than 10,000 rows. Split the file into smaller batches.")
  const rows = data.map((row, index) => {
    const rowNumber = header ? index + 2 : index + 1
    if (row.length !== columns.length) {
      fail(
        `CSV row ${rowNumber} has ${row.length} column${row.length === 1 ? "" : "s"} but the table has ${columns.length}.`,
      )
    }
    return row.map((cell) => (emptyAsNull && cell.trim().length === 0 ? null : cell))
  })
  return { columns, rows }
}

const jsonRows = (
  text: string,
  columnsValue: string,
  emptyAsNull: boolean,
): {
  readonly columns: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<unknown>>
} => {
  if (text.trim().length === 0) fail("Paste JSON records first.")
  const parsed = parseJson(text)
  if (!parsed.ok) return fail(parsed.message)
  if (!Array.isArray(parsed.value)) {
    return fail('Expected a JSON array of objects, for example [{ "name": "Ada" }].')
  }
  const value = parsed.value
  if (value.length === 0) return fail("The JSON array is empty. Add at least one record.")
  if (value.length > 10_000) {
    return fail("That is more than 10,000 records. Split the array into smaller batches.")
  }
  value.forEach((entry, index) => {
    if (!isRecord(entry)) fail(`JSON record ${index + 1} is not an object.`)
  })
  const records = value as ReadonlyArray<Readonly<Record<string, unknown>>>
  const explicit = parseColumnList(columnsValue)
  if (explicit === undefined) {
    const seen: Array<string> = []
    for (const record of records) {
      for (const key of Object.keys(record)) {
        if (!seen.includes(key)) seen.push(key)
      }
    }
    if (seen.length === 0) fail("The JSON records have no keys to turn into columns.")
    return {
      columns: seen,
      rows: records.map((record) =>
        seen.map((column) => {
          const value = record[column]
          if (typeof value === "string" && emptyAsNull && value.trim().length === 0) return null
          return value ?? null
        }),
      ),
    }
  }
  return {
    columns: explicit,
    rows: records.map((record) =>
      explicit.map((column) => {
        const value = record[column]
        if (typeof value === "string" && emptyAsNull && value.trim().length === 0) return null
        return value ?? null
      }),
    ),
  }
}

export interface InsertOptions {
  readonly source: SqlSource
  readonly table: string
  readonly columns: string
  readonly header: boolean
  readonly emptyAsNull: boolean
  readonly dialect: SqlDialect
}

export interface InsertOutput {
  readonly sql: string
  readonly columns: ReadonlyArray<string>
  readonly rowCount: number
}

export const buildInsert = (text: string, options: InsertOptions): InsertOutput => {
  const table = options.table.trim()
  if (table.length === 0) fail("Name the table to insert into.")
  const parsed =
    options.source === "json"
      ? jsonRows(text, options.columns, options.emptyAsNull)
      : csvRows(text, options.columns, options.header, options.emptyAsNull)
  const columnList = parsed.columns.map((column) => quoteColumn(column, options.dialect)).join(", ")
  const statements = parsed.rows.map(
    (row) =>
      `INSERT INTO ${quoteIdentifier(table, options.dialect)} (${columnList}) VALUES (${row
        .map((value) => sqlLiteral(value, options.dialect))
        .join(", ")});`,
  )
  return { sql: statements.join("\n"), columns: parsed.columns, rowCount: parsed.rows.length }
}

const numericText = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u

export interface InOptions {
  readonly inType: InValueType
  readonly column: string
  readonly dedupe: boolean
  readonly dialect: SqlDialect
}

export interface InOutput {
  readonly sql: string
  readonly values: ReadonlyArray<string>
  readonly numeric: number
  readonly quoted: number
}

export const buildInClause = (text: string, options: InOptions): InOutput => {
  if (text.trim().length === 0) fail("Paste at least one value for the IN list.")
  const rows = trimTrailingBlankRows(parseRows(text, detectDelimiter(text)))
  const raw = rows
    .flat()
    .map((value) => value.trim())
    .filter((value) => value.length > 0)
  if (raw.length === 0) fail("No values were found in this text.")
  const values = options.dedupe ? [...new Set(raw)] : raw
  if (values.length > 10_000)
    fail("That is more than 10,000 values. Split the list into smaller batches.")
  let numeric = 0
  let quoted = 0
  const rendered = values.map((value) => {
    const isNumeric = numericText.test(value)
    const asNumber = options.inType === "numbers" || (options.inType === "auto" && isNumeric)
    if (asNumber) {
      if (!isNumeric)
        fail(`“${value}” is not a number. Choose Detect or Strings, or fix the value.`)
      numeric += 1
      return value
    }
    quoted += 1
    return sqlString(value, options.dialect)
  })
  const column = options.column.trim()
  const prefix = column.length === 0 ? "" : `${quoteColumn(column, options.dialect)} `
  return {
    sql: `${prefix}IN (${rendered.join(", ")})`,
    values,
    numeric,
    quoted,
  }
}
