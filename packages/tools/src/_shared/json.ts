/**
 * JSON and delimited-text helpers shared by the two converter tools.
 * The parsing rules are copies of the frozen `code.ts` implementation so a
 * v1 starter keeps the same bytes when it is retargeted to the new presets.
 */

export type Delimiter = "," | ";" | "tab"

export interface JsonParseSuccess {
  readonly ok: true
  readonly value: unknown
}

export interface JsonParseFailure {
  readonly ok: false
  readonly message: string
}

export type JsonParseResult = JsonParseSuccess | JsonParseFailure

export class CsvParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "CsvParseError"
  }
}

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const messageOf = (cause: unknown): string =>
  cause instanceof Error ? cause.message : typeof cause === "string" ? cause : "Unknown error"

const lineColumnAt = (
  source: string,
  index: number,
): { readonly line: number; readonly column: number } => {
  const prefix = source.slice(0, index)
  const lastBreak = prefix.lastIndexOf("\n")
  return {
    line: prefix.split("\n").length,
    column: index - lastBreak,
  }
}

const jsonMessage = (source: string, cause: unknown): string => {
  const raw = messageOf(cause)
  const lineColumn = /line\s+(\d+)\s+column\s+(\d+)/iu.exec(raw)
  const positionMatch = /position\s+(\d+)/iu.exec(raw)
  const detail = raw
    .replace(/\s+\(line\s+\d+\s+column\s+\d+\)/iu, "")
    .replace(/\s+in JSON at position\s+\d+/iu, "")
    .replace(/\s+at position\s+\d+/iu, "")
  if (lineColumn !== null) {
    return `Invalid JSON at line ${lineColumn[1]}, column ${lineColumn[2]}. ${detail}`
  }
  if (positionMatch !== null) {
    const position = Number(positionMatch[1])
    const location = lineColumnAt(source, Number.isFinite(position) ? position : 0)
    return `Invalid JSON at line ${location.line}, column ${location.column}. ${detail}`
  }
  return `Invalid JSON. ${detail}`
}

export const parseJson = (source: string): JsonParseResult => {
  try {
    return { ok: true, value: JSON.parse(source) as unknown }
  } catch (cause) {
    return { ok: false, message: jsonMessage(source, cause) }
  }
}

export const delimiterCharacter = (delimiter: Delimiter): string =>
  delimiter === "tab" ? "\t" : delimiter

export const scalarText = (value: unknown): string => {
  if (value === null || value === undefined) return ""
  if (typeof value === "string") return value
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value)
  }
  return JSON.stringify(value) ?? ""
}

export const flattenJson = (value: unknown, path: string, cells: Map<string, string>): void => {
  if (Array.isArray(value)) {
    if (value.length === 0) return
    value.forEach((entry, index) => {
      flattenJson(entry, path.length === 0 ? String(index) : `${path}.${index}`, cells)
    })
    return
  }
  if (isRecord(value)) {
    const entries = Object.entries(value)
    if (entries.length === 0) return
    for (const [key, child] of entries) {
      flattenJson(child, path.length === 0 ? key : `${path}.${key}`, cells)
    }
    return
  }
  cells.set(path.length === 0 ? "value" : path, scalarText(value))
}

const csvCell = (value: string, delimiter: string): string =>
  /[",\r\n]/u.test(value) || value.includes(delimiter) || /^\s|\s$/u.test(value)
    ? `"${value.replaceAll('"', '""')}"`
    : value

export const toCsv = (rows: ReadonlyArray<ReadonlyArray<string>>, delimiter: string): string =>
  rows.map((row) => row.map((cell) => csvCell(cell, delimiter)).join(delimiter)).join("\n")

export const parseDelimited = (source: string, delimiter: string): Array<Array<string>> => {
  const rows: Array<Array<string>> = []
  let row: Array<string> = []
  let field = ""
  let quoted = false
  let fieldStarted = false
  const text = source.startsWith("\uFEFF") ? source.slice(1) : source

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index] ?? ""
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index += 1
        } else {
          quoted = false
        }
      } else {
        field += character
      }
      continue
    }
    if (character === '"') {
      quoted = true
      fieldStarted = true
    } else if (character === delimiter) {
      row.push(field)
      field = ""
      fieldStarted = false
    } else if (character === "\n" || character === "\r") {
      if (character === "\r" && text[index + 1] === "\n") index += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ""
      fieldStarted = false
    } else {
      field += character
      fieldStarted = true
    }
  }
  if (quoted)
    throw new CsvParseError("The CSV has an unclosed quoted field. Add the closing quote.")
  // `fieldStarted` keeps an empty quoted field (`a,""`) and a one-cell empty
  // row (`""`) that the old length checks silently dropped.
  if (fieldStarted || field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

export const rowIsBlank = (row: ReadonlyArray<string>): boolean =>
  row.every((cell) => cell.trim().length === 0)

export const uniqueHeaders = (headers: ReadonlyArray<string>, minimum: number): Array<string> => {
  const result: Array<string> = []
  const seen = new Map<string, number>()
  const count = Math.max(minimum, headers.length)
  for (let index = 0; index < count; index += 1) {
    const raw = headers[index]?.trim() ?? ""
    const base = raw.length > 0 ? raw : `column${index + 1}`
    const previous = seen.get(base) ?? 0
    seen.set(base, previous + 1)
    result.push(previous === 0 ? base : `${base}_${previous + 1}`)
  }
  return result
}

export const inferCsvValue = (raw: string): string | number | boolean | null => {
  const value = raw.trim()
  if (value === "") return raw
  if (/^true$/iu.test(value)) return true
  if (/^false$/iu.test(value)) return false
  if (/^null$/iu.test(value)) return null
  if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/u.test(value)) return Number(value)
  return raw
}
