import type { FieldIssue, FieldSpec, Fields, ListField } from "@liteutils/toolkit"

/** A raw list row: the field values plus an internal row id (see `ROW_ID`). */
export type RawRow = Readonly<Record<string, unknown>>
export type RawRows = ReadonlyArray<RawRow>

/**
 * Row identity is kept beside the row values, not in the decoded value: the
 * toolkit only reads the item fields, so an extra key never reaches compute.
 * It lets `SortableList` keep focus on the moved row instead of its old index.
 */
export const ROW_ID = "__liteutilsRowId"

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/**
 * Normalise one raw value against its field. Numbers are kept as text so a
 * half-typed `1.` survives; lists are normalised row by row.
 */
export const rawValue = (spec: FieldSpec, value: unknown): unknown => {
  switch (spec.type) {
    case "number":
      if (typeof value === "string") return value
      if (typeof value === "number" && Number.isFinite(value)) return String(value)
      return String(spec.default)
    case "toggle":
      return typeof value === "boolean" ? value : spec.default
    case "list":
      return listRows(spec, value)
    default:
      return typeof value === "string" ? value : spec.default
  }
}

/** The raw defaults for a group of fields. `overrides` is partial on purpose. */
export const rawValues = (
  fields: Fields,
  overrides: Readonly<Record<string, unknown>> = {},
): Readonly<Record<string, unknown>> =>
  Object.fromEntries(
    Object.entries(fields).map(([key, spec]) => [
      key,
      rawValue(spec, Object.hasOwn(overrides, key) ? overrides[key] : undefined),
    ]),
  )

/** One new row with every item field present at its raw default. */
export const defaultRow = (fields: Fields, row?: unknown): RawRow => {
  const source = isRecord(row) ? row : {}
  return Object.fromEntries(
    Object.entries(fields).map(([key, spec]) => [key, rawValue(spec, source[key])]),
  )
}

/**
 * The rows a list control edits. Extra keys (including `ROW_ID`) survive, so
 * re-renders and reorders do not lose row identity; the toolkit ignores them
 * when it decodes the item fields.
 */
export const listRows = (spec: ListField, value: unknown): RawRows => {
  const source = Array.isArray(value) ? value : spec.default
  return source.map((row) => (isRecord(row) ? { ...row } : {}))
}

/** The first issue exactly at `path`; nested rows look up their own path. */
export const issueAt = (issues: ReadonlyArray<FieldIssue>, path: string): FieldIssue | undefined =>
  issues.find((issue) => issue.field === path)

export const issueCountUnder = (issues: ReadonlyArray<FieldIssue>, path: string): number =>
  issues.filter((issue) => issue.field === path || issue.field.startsWith(`${path}[`)).length

/**
 * Stable row ids for `SortableList`. Stored ids are reused; a row without one
 * gets its position as a temporary id until the next edit persists an id.
 */
export const rowIds = (path: string, rows: RawRows): ReadonlyArray<string> => {
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const stored = row[ROW_ID]
    const base = typeof stored === "string" && stored.length > 0 ? stored : `${path}:row-${index}`
    let id = base
    let suffix = 1
    while (seen.has(id)) id = `${base}~${suffix++}`
    seen.add(id)
    return id
  })
}

/** Persist an id on every row before a reorder, add or remove. */
export const withRowIds = (path: string, rows: RawRows): RawRows => {
  const ids = rowIds(path, rows)
  return rows.map((row, index) => ({ ...row, [ROW_ID]: ids[index] }))
}

const nextRowId = (path: string, rows: RawRows, ids: ReadonlyArray<string>): string => {
  let index = rows.length
  let candidate = `${path}:row-${index}`
  while (ids.includes(candidate)) candidate = `${path}:row-${index++}`
  return candidate
}

export const addListRow = (path: string, spec: ListField, rows: RawRows): RawRows => {
  const identified = withRowIds(path, rows)
  const ids = rowIds(path, identified)
  return [...identified, { ...defaultRow(spec.item), [ROW_ID]: nextRowId(path, identified, ids) }]
}

export const removeListRow = (path: string, rows: RawRows, index: number): RawRows => {
  if (index < 0 || index >= rows.length) return rows
  return withRowIds(
    path,
    rows.filter((_, at) => at !== index),
  )
}

export const updateListRow = (
  path: string,
  rows: RawRows,
  index: number,
  key: string,
  value: unknown,
): RawRows =>
  withRowIds(
    path,
    rows.map((row, at) => (at === index ? { ...row, [key]: value } : row)),
  )

export const moveListRow = (path: string, rows: RawRows, from: number, to: number): RawRows => {
  const identified = withRowIds(path, rows)
  if (from < 0 || from >= identified.length || to < 0 || to >= identified.length) {
    return identified
  }
  const next = [...identified]
  const [moved] = next.splice(from, 1)
  if (moved === undefined) return identified
  next.splice(to, 0, moved)
  return next
}

const pad = (value: number): string => String(value).padStart(2, "0")

/** A local calendar day, for `today` and the date input. */
export const localDate = (date: Date): string =>
  `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

const DATE_VALUE =
  /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/u

export interface DateParts {
  readonly date: string
  readonly time: string
}

/**
 * Split a raw date field into the date and time inputs. `today` resolves at
 * render time; a malformed value shows today so the control stays usable
 * while the issue remains next to it.
 */
export const dateParts = (raw: string, now: Date = new Date()): DateParts => {
  if (raw === "today" || raw.trim().length === 0) {
    return { date: localDate(now), time: "00:00" }
  }
  const match = DATE_VALUE.exec(raw.trim())
  if (match === null) return { date: localDate(now), time: "00:00" }
  return { date: match[1] ?? localDate(now), time: match[2] ?? "00:00" }
}

export const dateTimeValue = (parts: DateParts): string =>
  parts.time === "00:00" ? `${parts.date}T00:00` : `${parts.date}T${parts.time}`

const CALENDAR_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u

export const isCalendarDate = (value: string): boolean => {
  const match = CALENDAR_DATE.exec(value)
  if (match === null) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (month < 1 || month > 12 || day < 1) return false
  const date = new Date(0)
  date.setUTCHours(0, 0, 0, 0)
  date.setUTCFullYear(year, month - 1, day)
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

const ISO_TIME = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/u

export const isIsoTime = (value: string): boolean => ISO_TIME.test(value)

/** The six-digit lowercase hex form of a CSS color, or `#000000`. */
export const hexOf = (value: string): string => {
  if (/^#[0-9a-f]{6}$/iu.test(value)) return value.toLowerCase()
  if (/^#[0-9a-f]{8}$/iu.test(value)) return value.slice(0, 7).toLowerCase()
  if (/^#[0-9a-f]{3}$/iu.test(value)) {
    const [r, g, b] = value.slice(1)
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  if (/^#[0-9a-f]{4}$/iu.test(value)) {
    const [r, g, b] = value.slice(1)
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase()
  }
  return "#000000"
}

const RGB_VALUE = /^rgba?\(([^()]*)\)$/iu

const channelsOf = (value: string): ReadonlyArray<number> | undefined => {
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/iu.exec(value.trim())
  if (hex !== null) {
    let digits = hex[1] ?? ""
    if (digits.length === 3 || digits.length === 4) {
      digits = digits
        .split("")
        .map((digit) => `${digit}${digit}`)
        .join("")
    }
    if (digits.length === 6) digits = `${digits}ff`
    const channel = (at: number): number => Number.parseInt(digits.slice(at, at + 2), 16)
    return [channel(0), channel(2), channel(4), channel(6) / 255]
  }
  const rgb = RGB_VALUE.exec(value.trim())
  if (rgb === null) return undefined
  const parts = (rgb[1] ?? "")
    .replaceAll("/", " ")
    .split(/[\s,]+/u)
    .filter((part) => part.length > 0)
  if (parts.length !== 3 && parts.length !== 4) return undefined
  const numbers = parts.map((part) => Number(part))
  if (!numbers.every(Number.isFinite)) return undefined
  const [r = 0, g = 0, b = 0, alpha = 1] = numbers
  return [r, g, b, alpha]
}

/** The alpha channel of a hex or rgb(a) color, falling back to 1. */
export const alphaOf = (value: string): number => {
  const channels = channelsOf(value)
  const alpha = channels?.[3]
  if (alpha === undefined) return 1
  return Math.min(1, Math.max(0, alpha))
}

const hexChannel = (channel: number): string =>
  Math.round(Math.min(255, Math.max(0, channel)))
    .toString(16)
    .padStart(2, "0")

/** Replace the alpha channel of a hex or rgb(a) color with `alpha` (0..1). */
export const withAlpha = (value: string, alpha: number): string => {
  const channels = channelsOf(value)
  if (channels === undefined) return value
  const clamp = Math.min(1, Math.max(0, alpha))
  const [r = 0, g = 0, b = 0] = channels
  const a = Math.round(clamp * 255)
  return `#${hexChannel(r)}${hexChannel(g)}${hexChannel(b)}${hexChannel(a)}`
}
