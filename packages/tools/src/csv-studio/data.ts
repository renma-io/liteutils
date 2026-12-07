import {
  CsvParseError,
  delimiterCharacter,
  parseDelimited,
  rowIsBlank,
  toCsv,
  uniqueHeaders,
  type Delimiter,
} from "../_shared/json.ts"

export interface ParsedCsv {
  readonly delimiter: string
  readonly headers: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<string>>
}

export type CsvFailure =
  | { readonly kind: "empty" }
  | { readonly kind: "parse"; readonly message: string }
  | { readonly kind: "no-rows" }

export type CsvOutcome =
  | { readonly ok: true; readonly csv: ParsedCsv }
  | { readonly ok: false; readonly failure: CsvFailure }

export type ColumnKind = "empty" | "boolean" | "number" | "date" | "text"

export interface ColumnProfile {
  readonly header: string
  readonly kind: ColumnKind
  readonly filled: number
  readonly missing: number
  readonly unique: number
  readonly example: string
}

const NUMBER_TOKEN = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/u
const BOOLEAN_TOKEN = /^(?:true|false)$/iu
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u

/** Read a finite number, or nothing when the cell is blank or not numeric. */
export const numberCell = (raw: string): number | undefined => {
  const value = raw.trim()
  if (!NUMBER_TOKEN.test(value)) return undefined
  const number = Number(value)
  return Number.isFinite(number) ? number : undefined
}

const isIsoDate = (value: string): boolean => {
  if (!ISO_DATE.test(value)) return false
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export const columnKind = (values: ReadonlyArray<string>): ColumnKind => {
  const filled = values.filter((value) => value.trim().length > 0)
  if (filled.length === 0) return "empty"
  if (filled.every((value) => BOOLEAN_TOKEN.test(value.trim()))) return "boolean"
  if (filled.every((value) => numberCell(value) !== undefined)) return "number"
  if (filled.every((value) => isIsoDate(value.trim()))) return "date"
  return "text"
}

export const profileColumn = (header: string, values: ReadonlyArray<string>): ColumnProfile => {
  const filled = values.filter((value) => value.trim().length > 0)
  return {
    header,
    kind: columnKind(values),
    filled: filled.length,
    missing: values.length - filled.length,
    unique: new Set(filled).size,
    example: filled[0] ?? "",
  }
}

export const profileColumns = (
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
): ReadonlyArray<ColumnProfile> =>
  headers.map((header, index) =>
    profileColumn(
      header,
      rows.map((row) => row[index] ?? ""),
    ),
  )

/**
 * Parse the text pane with the shared CSV rules. Blank rows are dropped before
 * the header is read; headers are trimmed, padded and de-duplicated exactly
 * like CSV Cleaner, so the two pages agree on the same input.
 */
export const readCsv = (text: string, delimiter: Delimiter, trim: boolean): CsvOutcome => {
  if (text.trim().length === 0) return { ok: false, failure: { kind: "empty" } }
  const character = delimiterCharacter(delimiter)
  let parsed: Array<Array<string>>
  try {
    parsed = parseDelimited(text, character)
  } catch (cause) {
    return {
      ok: false,
      failure: {
        kind: "parse",
        message:
          cause instanceof CsvParseError ? cause.message : "Check the quoted fields and try again.",
      },
    }
  }

  const rows = parsed.filter((row) => !rowIsBlank(row))
  if (rows.length === 0) return { ok: false, failure: { kind: "no-rows" } }
  const headerRow = rows[0] ?? []
  const width = Math.max(...rows.map((row) => row.length))
  const clean = (value: string): string => (trim ? value.trim() : value)
  const headers = uniqueHeaders(headerRow.map(clean), width)
  return {
    ok: true,
    csv: {
      delimiter: character,
      headers,
      rows: rows
        .slice(1)
        .map((row) => Array.from({ length: width }, (_, index) => clean(row[index] ?? ""))),
    },
  }
}

export const csvText = (
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string>>,
  delimiter: string,
): string => toCsv([headers, ...rows], delimiter)

export const splitList = (value: string): Array<string> =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

export const findColumn = (headers: ReadonlyArray<string>, name: string): number => {
  const query = name.trim()
  if (query.length === 0) return -1
  const exact = headers.indexOf(query)
  if (exact !== -1) return exact
  const lowered = query.toLocaleLowerCase("en-US")
  return headers.findIndex((header) => header.toLocaleLowerCase("en-US") === lowered)
}

export interface ColumnSelection {
  readonly indexes: ReadonlyArray<number>
  readonly missing: ReadonlyArray<string>
}

export const selectColumns = (
  headers: ReadonlyArray<string>,
  names: ReadonlyArray<string>,
): ColumnSelection => {
  const indexes: Array<number> = []
  const missing: Array<string> = []
  for (const name of names) {
    const index = findColumn(headers, name)
    if (index === -1) {
      missing.push(name)
    } else if (!indexes.includes(index)) {
      indexes.push(index)
    }
  }
  return { indexes, missing }
}

export const formatNumber = (value: number): string =>
  Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)))

export const formatPercent = (part: number, whole: number): string => {
  if (whole === 0) return "0%"
  const percent = (part / whole) * 100
  return `${percent.toFixed(1).replace(/\.0$/u, "")}%`
}

export const capitalize = (value: string): string =>
  value.length === 0 ? value : `${value.charAt(0).toUpperCase()}${value.slice(1)}`

export const lowerCase = (value: string): string => value.toLocaleLowerCase("en-US")
