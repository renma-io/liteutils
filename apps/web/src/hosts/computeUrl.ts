import type { FieldSpec, Fields } from "@liteutils/toolkit"

/**
 * Safe compute-tool field types for URL state (CONTRACTS §3). Text and list
 * values never enter the URL: they may be private, and links get shared.
 */
const isUrlStateField = (field: FieldSpec): boolean =>
  field.type === "number" ||
  field.type === "choice" ||
  field.type === "toggle" ||
  field.type === "color" ||
  field.type === "date"

const paramsOf = (search: string): URLSearchParams =>
  new URLSearchParams(search.startsWith("?") ? search.slice(1) : search)

const TOGGLE_TRUE = new Set(["true", "1", "on", "yes"])
const TOGGLE_FALSE = new Set(["false", "0", "off", "no"])

/**
 * Read the safe field values from a query string. Unknown, locked and
 * unsafe fields are ignored; a repeated parameter keeps its first value.
 */
export const readUrlState = (
  fields: Fields,
  locked: ReadonlySet<string>,
  search: string,
): Readonly<Record<string, unknown>> => {
  const params = paramsOf(search)
  const values: Record<string, unknown> = {}

  for (const [key, field] of Object.entries(fields)) {
    if (locked.has(key) || !isUrlStateField(field)) continue
    const raw = params.get(key)
    if (raw === null || raw.length === 0) continue

    switch (field.type) {
      case "number":
        // Keep the raw token: decodeValues owns the issue message for a
        // hand-edited URL such as ?years=zero.
        values[key] = raw
        break
      case "choice":
        if (field.options.some((option) => option.value === raw)) values[key] = raw
        break
      case "toggle": {
        const token = raw.trim().toLowerCase()
        if (TOGGLE_TRUE.has(token)) values[key] = true
        else if (TOGGLE_FALSE.has(token)) values[key] = false
        break
      }
      case "color":
      case "date":
        values[key] = raw
        break
      default:
        break
    }
  }

  return values
}

const isScalar = (value: unknown): value is string | number | boolean =>
  typeof value === "string" || typeof value === "number" || typeof value === "boolean"

const differsFromDefault = (value: unknown, fallback: unknown): boolean =>
  typeof value === "boolean" || typeof fallback === "boolean"
    ? value !== fallback
    : String(value) !== String(fallback)

/**
 * Write the non-default safe values into the current query, keeping every
 * undeclared parameter (utm tags, a future recipe filter) and every text or
 * list field out of the URL. Returns "" when no parameter remains.
 */
export const urlStateFor = (
  fields: Fields,
  defaults: Readonly<Record<string, unknown>>,
  raw: Readonly<Record<string, unknown>>,
  locked: ReadonlySet<string>,
  currentSearch = "",
): string => {
  const params = paramsOf(currentSearch)

  for (const [key, field] of Object.entries(fields)) {
    if (!isUrlStateField(field)) continue
    params.delete(key)
    if (locked.has(key)) continue
    if (!Object.hasOwn(raw, key)) continue

    const value = raw[key]
    if (!isScalar(value)) continue
    if (typeof value === "string" && value.length === 0) continue
    if (!differsFromDefault(value, defaults[key])) continue
    params.set(key, String(value))
  }

  const query = params.toString()
  return query.length === 0 ? "" : `?${query}`
}
