/**
 * Pure parsing helpers for tool receipts. The pipeline still returns one text
 * receipt per run; these helpers recover the structure that is already in the
 * text so the view can render a metric, a stats grid, a table, a diff or a
 * palette instead of one anonymous <pre>.
 *
 * They are deliberately conservative: when a receipt does not look like a
 * table or a diff, the caller falls back to a code block with the full text,
 * so no information is ever lost.
 */

export interface Stat {
  readonly label: string
  readonly value: string
}

export interface TableData {
  readonly header: ReadonlyArray<string>
  readonly rows: ReadonlyArray<ReadonlyArray<string>>
}

const TITLE_WORDS =
  /^(output|result|results|summary|input|note|notes|tip|warning|example|details)$/i

const isSeparator = (line: string): boolean => /^[\s|:=-]+$/.test(line)

const cleanLabel = (label: string): string =>
  label
    .replace(/^[>\-*•]\s*/, "")
    .replace(/:$/, "")
    .trim()

const cleanValue = (value: string): string => value.replace(/\s+/g, " ").trim()

const looksLikeCode = (line: string): boolean =>
  /^[{[\]}]/.test(line) ||
  /^["'`]/.test(line) ||
  /^(<|\/\/|\/\*|#include|import |export |const |let |var |function |def |class )/.test(line)

const splitStat = (line: string): Stat | undefined => {
  const trimmed = line.trim()
  if (trimmed.length === 0 || trimmed.startsWith("|") || isSeparator(trimmed)) return undefined
  if (looksLikeCode(trimmed)) return undefined

  const colon = /^(.{1,48}?):\s+(.+)$/.exec(trimmed)
  if (colon !== null) {
    const label = cleanLabel(colon[1] ?? "")
    const value = cleanValue(colon[2] ?? "")
    if (label.length === 0 || value.length === 0) return undefined
    if (/["'`]/.test(label) || /[<>]/.test(label)) return undefined
    if (/^(https?|data|mailto)$/i.test(label)) return undefined
    if (TITLE_WORDS.test(label) && !/\d/.test(value)) return undefined
    return { label, value }
  }

  const columns = /^(.{1,40}?)\s{2,}(\S.*)$/.exec(trimmed)
  if (columns !== null) {
    const label = cleanLabel(columns[1] ?? "")
    const value = cleanValue(columns[2] ?? "")
    if (label.length === 0 || value.length === 0) return undefined
    if (TITLE_WORDS.test(label)) return undefined
    return { label, value }
  }

  return undefined
}

/** Every `label: value` or `label  value` line, first occurrence per label. */
export const parseStats = (text: string): ReadonlyArray<Stat> => {
  const seen = new Set<string>()
  const stats: Array<Stat> = []
  for (const line of text.split(/\r?\n/)) {
    const stat = splitStat(line)
    if (stat === undefined) continue
    const key = `${stat.label.toLowerCase()}\u0000${stat.value}`
    if (seen.has(key)) continue
    seen.add(key)
    stats.push(stat)
  }
  return stats
}

const splitColumns = (line: string): ReadonlyArray<string> | undefined => {
  const trimmed = line.trim()
  if (trimmed.includes("|")) {
    const cells = trimmed.replace(/^\|/, "").replace(/\|$/, "").split("|")
    return cells.map((cell) => cell.trim())
  }
  if (trimmed.includes("\t")) return trimmed.split("\t").map((cell) => cell.trim())
  if (/\s{2,}/.test(trimmed)) return trimmed.split(/\s{2,}/).map((cell) => cell.trim())
  return undefined
}

/** The first consistent multi-column block of at least three rows. */
export const parseTable = (text: string): TableData | undefined => {
  const lines = text.split(/\r?\n/).map((line) => line.trimEnd())
  let start = 0
  while (start < lines.length) {
    const candidate = (lines[start] ?? "").trim()
    const first = looksLikeCode(candidate) ? undefined : splitColumns(candidate)
    if (first === undefined || first.length < 2) {
      start += 1
      continue
    }
    const block: Array<ReadonlyArray<string>> = [first]
    let index = start + 1
    while (index < lines.length) {
      const line = lines[index] ?? ""
      if (line.trim().length === 0) break
      if (looksLikeCode(line.trim())) break
      const cells = splitColumns(line)
      if (cells === undefined || cells.length !== first.length) break
      if (!cells.every((cell) => isSeparator(cell) || /^:?-{2,}:?$/.test(cell))) {
        block.push(cells)
      }
      index += 1
    }
    if (block.length >= 3) {
      const [header = [], ...rows] = block
      return { header, rows }
    }
    start += 1
  }
  return undefined
}

const COLOR_TOKEN =
  /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b|rgba?\([^)]{3,60}\)|hsla?\([^)]{3,60}\)|oklch\([^)]{3,60}\)/gi

/** Every complete color value in the text, deduplicated, in display order. */
export const parseColors = (text: string): ReadonlyArray<string> => {
  const seen = new Set<string>()
  const colors: Array<string> = []
  for (const match of text.matchAll(COLOR_TOKEN)) {
    const color = match[0]
    const key = color.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    colors.push(color)
  }
  return colors
}

/** True when the receipt has the shape of a line diff. */
export const looksLikeDiff = (text: string): boolean => {
  let added = 0
  let removed = 0
  for (const line of text.split(/\r?\n/)) {
    if (/^\+\+\+|^---/.test(line)) continue
    if (line.startsWith("+")) added += 1
    if (line.startsWith("-")) removed += 1
  }
  return added + removed >= 2
}

/** The parsed value when the whole receipt is one JSON document. */
export const parseJson = (text: string): { readonly value: unknown } | undefined => {
  const trimmed = text.trim()
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return undefined
  try {
    return { value: JSON.parse(trimmed) }
  } catch {
    return undefined
  }
}

const METRIC_LABEL =
  /(total|result|balance|payment|bmi|score|ratio|amount|pace|calories|tdee|margin|roi|interest|answer|final|output|value)/i

/**
 * The one value worth showing large. Prefers a stat whose label reads like the
 * answer, then the first stat that contains a number.
 */
export const primaryMetric = (
  stats: ReadonlyArray<Stat>,
): Stat | undefined =>
  stats.find((stat) => METRIC_LABEL.test(stat.label) && /\d/.test(stat.value)) ??
  stats.find((stat) => /\d/.test(stat.value))
