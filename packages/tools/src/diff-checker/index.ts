import { B, defineCompute, type DiffLine } from "@liteutils/toolkit"
import { parseJson } from "../_shared/json.ts"
import { meta } from "./meta.ts"

type DiffKind = "equal" | "delete" | "insert"

interface DiffOperation {
  readonly kind: DiffKind
  readonly line: string
}

interface HunkRange {
  readonly start: number
  readonly end: number
}

const sortJson = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((entry) => sortJson(entry))
  if (typeof value === "object" && value !== null) {
    const record = value as Readonly<Record<string, unknown>>
    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, sortJson(record[key])] as const),
    )
  }
  return value
}

/** Parse JSON, sort every object key recursively, and pretty-print it. */
export const canonicalJson = (
  source: string,
):
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly message: string } => {
  const parsed = parseJson(source)
  if (!parsed.ok) return { ok: false, message: parsed.message }
  return { ok: true, text: JSON.stringify(sortJson(parsed.value), null, 2) }
}

const splitLines = (value: string): ReadonlyArray<string> =>
  value.length === 0 ? [] : value.replace(/\r\n?/gu, "\n").split("\n")

/** Copied from the frozen legacy diff so line pairing stays byte-identical. */
const diffLines = (
  before: ReadonlyArray<string>,
  after: ReadonlyArray<string>,
  ignoreWhitespace: boolean,
): ReadonlyArray<DiffOperation> | undefined => {
  if (before.length * after.length > 4_000_000) return undefined
  const normalize = (line: string): string =>
    ignoreWhitespace ? line.trim().replace(/\s+/gu, " ") : line
  const beforeKeys = before.map(normalize)
  const afterKeys = after.map(normalize)
  const width = after.length + 1
  const table: Array<Uint32Array> = Array.from(
    { length: before.length + 1 },
    () => new Uint32Array(width),
  )
  for (let row = before.length - 1; row >= 0; row -= 1) {
    for (let column = after.length - 1; column >= 0; column -= 1) {
      const current = table[row]
      const next = table[row + 1]
      if (current === undefined || next === undefined) continue
      current[column] =
        beforeKeys[row] === afterKeys[column]
          ? (next[column + 1] ?? 0) + 1
          : Math.max(next[column] ?? 0, current[column + 1] ?? 0)
    }
  }

  const operations: Array<DiffOperation> = []
  let row = 0
  let column = 0
  while (row < before.length && column < after.length) {
    if (beforeKeys[row] === afterKeys[column]) {
      operations.push({ kind: "equal", line: before[row] ?? "" })
      row += 1
      column += 1
    } else if ((table[row + 1]?.[column] ?? 0) >= (table[row]?.[column + 1] ?? 0)) {
      operations.push({ kind: "delete", line: before[row] ?? "" })
      row += 1
    } else {
      operations.push({ kind: "insert", line: after[column] ?? "" })
      column += 1
    }
  }
  while (row < before.length) {
    operations.push({ kind: "delete", line: before[row] ?? "" })
    row += 1
  }
  while (column < after.length) {
    operations.push({ kind: "insert", line: after[column] ?? "" })
    column += 1
  }
  return operations
}

const hunksOf = (operations: ReadonlyArray<DiffOperation>): ReadonlyArray<HunkRange> => {
  const context = 3
  const ranges: Array<{ start: number; end: number }> = []
  operations.forEach((operation, index) => {
    if (operation.kind === "equal") return
    const start = Math.max(0, index - context)
    const end = Math.min(operations.length, index + context + 1)
    const previous = ranges[ranges.length - 1]
    if (previous !== undefined && start <= previous.end) {
      previous.end = Math.max(previous.end, end)
    } else {
      ranges.push({ start, end })
    }
  })
  return ranges
}

const unifiedDiff = (
  operations: ReadonlyArray<DiffOperation>,
  beforeLength: number,
  afterLength: number,
  additions: number,
  deletions: number,
  ranges: ReadonlyArray<HunkRange>,
  ignoreWhitespace: boolean,
): string => {
  const oldBefore = Array.from({ length: operations.length }, () => 0)
  const newBefore = Array.from({ length: operations.length }, () => 0)
  let oldLine = 1
  let newLine = 1
  operations.forEach((operation, index) => {
    oldBefore[index] = oldLine
    newBefore[index] = newLine
    if (operation.kind !== "insert") oldLine += 1
    if (operation.kind !== "delete") newLine += 1
  })

  const lines = [
    `+${additions} -${deletions} · ${ranges.length} hunk${ranges.length === 1 ? "" : "s"} · ${beforeLength} → ${afterLength} lines${ignoreWhitespace ? " · whitespace ignored" : ""}`,
    "",
    "--- original",
    "+++ revised",
  ]
  for (const range of ranges) {
    const slice = operations.slice(range.start, range.end)
    const oldCount = slice.filter((operation) => operation.kind !== "insert").length
    const newCount = slice.filter((operation) => operation.kind !== "delete").length
    lines.push(
      `@@ -${oldBefore[range.start] ?? 1},${oldCount} +${newBefore[range.start] ?? 1},${newCount} @@`,
    )
    for (const operation of slice) {
      if (operation.kind === "equal") lines.push(` ${operation.line}`)
      else if (operation.kind === "delete") lines.push(`-${operation.line}`)
      else lines.push(`+${operation.line}`)
    }
  }
  return lines.join("\n")
}

const blockLine = (operation: DiffOperation): DiffLine => ({
  op: operation.kind === "insert" ? "add" : operation.kind === "delete" ? "del" : "same",
  text: operation.line,
})

export default defineCompute(meta, {
  compute: (values) => {
    let beforeText = values.before
    let afterText = values.after
    if (values.mode === "json") {
      const original = canonicalJson(values.before)
      if (!original.ok) {
        return {
          blocks: [
            B.notice(
              "error",
              "The original is not valid JSON.",
              `${original.message} Fix the original pane, then compare again.`,
            ),
          ],
        }
      }
      const revised = canonicalJson(values.after)
      if (!revised.ok) {
        return {
          blocks: [
            B.notice(
              "error",
              "The revised version is not valid JSON.",
              `${revised.message} Fix the revised pane, then compare again.`,
            ),
          ],
        }
      }
      beforeText = original.text
      afterText = revised.text
    }
    const before = splitLines(beforeText)
    const after = splitLines(afterText)
    if (before.length === 0 && after.length === 0) {
      return {
        blocks: [
          B.notice(
            "error",
            "Add an original and a revised version.",
            "Paste text into both panes to compare them. One empty side is allowed when everything was added or removed.",
          ),
        ],
      }
    }

    const ignoreWhitespace = values.mode === "json" ? false : values.ignoreWhitespace
    const operations = diffLines(before, after, ignoreWhitespace)
    if (operations === undefined) {
      return {
        blocks: [
          B.notice(
            "error",
            "These versions are too large for a line diff.",
            "Try fewer than 2,000 lines per side. A smaller excerpt is easier to review anyway.",
          ),
        ],
      }
    }

    const additions = operations.filter((operation) => operation.kind === "insert").length
    const deletions = operations.filter((operation) => operation.kind === "delete").length
    const ranges = hunksOf(operations)
    const diffBlock = B.diff(operations.map(blockLine))

    if (additions === 0 && deletions === 0) {
      const text =
        values.mode === "json"
          ? `No differences in these JSON values. ${before.length} line${before.length === 1 ? "" : "s"} compared.`
          : `No differences${ignoreWhitespace ? " after ignoring whitespace" : ""}. ${before.length} line${before.length === 1 ? "" : "s"} compared.`
      return {
        primaryText: text,
        blocks: [
          diffBlock,
          B.stats([
            ["Lines compared", String(before.length)],
            ["Additions", "0"],
            ["Deletions", "0"],
            ["Hunks", "0"],
          ]),
          B.notice(
            "info",
            values.mode === "json"
              ? "No differences after sorting JSON keys."
              : ignoreWhitespace
                ? "No differences after ignoring whitespace."
                : "No differences.",
            values.mode === "json"
              ? "Object keys are sorted recursively before the comparison, so a different key order is not a change."
              : ignoreWhitespace
                ? "Whitespace was trimmed and repeated spaces were collapsed before comparing."
                : "Both versions contain the same lines in the same order.",
          ),
        ],
      }
    }

    const text = unifiedDiff(
      operations,
      before.length,
      after.length,
      additions,
      deletions,
      ranges,
      ignoreWhitespace,
    )
    return {
      primaryText: text,
      blocks: [
        diffBlock,
        B.stats([
          ["Additions", String(additions)],
          ["Deletions", String(deletions)],
          ["Hunks", String(ranges.length)],
          ["Lines", `${before.length} → ${after.length}`],
        ]),
      ],
    }
  },
})
