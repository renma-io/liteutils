import { CsvParseError, parseDelimited, toCsv } from "../_shared/json.ts"
import type { DelimiterKey, SourceKey } from "./meta.ts"

export const delimiterCharacter = (key: DelimiterKey): string => {
  switch (key) {
    case "semicolon":
      return ";"
    case "tab":
      return "\t"
    case "pipe":
      return "|"
    case "comma":
      return ","
  }
}

export const delimiterLabel = (key: DelimiterKey): string => {
  switch (key) {
    case "semicolon":
      return "semicolon"
    case "tab":
      return "tab"
    case "pipe":
      return "pipe"
    case "comma":
      return "comma"
  }
}

const CANDIDATES: ReadonlyArray<DelimiterKey> = ["comma", "tab", "semicolon", "pipe"]

/**
 * Count unquoted delimiter candidates on the first non-empty line. Quoted
 * fields are skipped so a comma inside `"Lovelace, Ada"` cannot outvote a tab.
 */
export const detectDelimiter = (source: string): DelimiterKey => {
  const firstLine =
    source
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ""
  const counts = new Map<DelimiterKey, number>(CANDIDATES.map((key) => [key, 0]))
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
    for (const key of CANDIDATES) {
      if (delimiterCharacter(key) === character) {
        counts.set(key, (counts.get(key) ?? 0) + 1)
      }
    }
  }
  let best: DelimiterKey = "comma"
  let bestCount = 0
  for (const key of CANDIDATES) {
    const count = counts.get(key) ?? 0
    if (count > bestCount) {
      best = key
      bestCount = count
    }
  }
  return best
}

export type CsvParseOutcome =
  | {
      readonly ok: true
      readonly rows: ReadonlyArray<ReadonlyArray<string>>
      readonly delimiter: DelimiterKey
    }
  | { readonly ok: false; readonly message: string }

export const parseCsv = (source: string, from: SourceKey): CsvParseOutcome => {
  if (source.trim().length === 0) {
    return { ok: false, message: "Paste delimited rows first." }
  }
  const delimiter = from === "auto" ? detectDelimiter(source) : from
  try {
    const rows = parseDelimited(source, delimiterCharacter(delimiter))
    if (rows.length === 0) {
      return { ok: false, message: "No rows were found in this text." }
    }
    return { ok: true, rows, delimiter }
  } catch (cause) {
    return {
      ok: false,
      message:
        cause instanceof CsvParseError
          ? cause.message
          : "The rows could not be read. Check the quoted fields and try again.",
    }
  }
}

const escapeCell = (value: string, delimiter: string, quoteAll: boolean): string => {
  const needsQuotes =
    quoteAll ||
    value.includes(delimiter) ||
    value.includes('"') ||
    /[\r\n]/u.test(value) ||
    /^\s|\s$/u.test(value)
  return needsQuotes ? `"${value.replaceAll('"', '""')}"` : value
}

export const formatCsv = (
  rows: ReadonlyArray<ReadonlyArray<string>>,
  to: DelimiterKey,
  quote: "minimal" | "all",
  lineEnding: "lf" | "crlf",
): string => {
  const delimiter = delimiterCharacter(to)
  const body =
    quote === "all"
      ? rows.map((row) => row.map((cell) => escapeCell(cell, delimiter, true)).join(delimiter))
      : rows.map((row) => row.map((cell) => escapeCell(cell, delimiter, false)).join(delimiter))
  const text = body.join(lineEnding === "crlf" ? "\r\n" : "\n")
  return text
}

/** Kept for callers that want the frozen writer's exact minimal quoting. */
export const minimalCsv = (rows: ReadonlyArray<ReadonlyArray<string>>, to: DelimiterKey): string =>
  toCsv(rows, delimiterCharacter(to))

export interface CsvValidation {
  readonly dataRows: number
  readonly columns: number
  readonly blankRows: ReadonlyArray<number>
  readonly ragged: ReadonlyArray<{ readonly row: number; readonly columns: number }>
  readonly duplicateHeaders: ReadonlyArray<string>
  readonly blankHeaders: ReadonlyArray<number>
}

export const validateRows = (rows: ReadonlyArray<ReadonlyArray<string>>): CsvValidation => {
  const header = rows[0] ?? []
  const width = header.length
  const blankRows: Array<number> = []
  const ragged: Array<{ row: number; columns: number }> = []
  const seen = new Map<string, number>()
  const duplicateHeaders: Array<string> = []
  const blankHeaders: Array<number> = []

  header.forEach((cell, index) => {
    const name = cell.trim()
    if (name.length === 0) blankHeaders.push(index + 1)
    else {
      const count = (seen.get(name) ?? 0) + 1
      seen.set(name, count)
      if (count === 2) duplicateHeaders.push(name)
    }
  })

  rows.slice(1).forEach((row, index) => {
    const rowNumber = index + 2
    if (row.every((cell) => cell.trim().length === 0)) {
      blankRows.push(rowNumber)
      return
    }
    if (row.length !== width) ragged.push({ row: rowNumber, columns: row.length })
  })

  return {
    dataRows: Math.max(0, rows.length - 1),
    columns: width,
    blankRows,
    ragged,
    duplicateHeaders,
    blankHeaders,
  }
}
