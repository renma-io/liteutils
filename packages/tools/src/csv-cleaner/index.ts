import { B, defineCompute } from "@liteutils/toolkit"
import {
  CsvParseError,
  delimiterCharacter,
  parseDelimited,
  rowIsBlank,
  toCsv,
  uniqueHeaders,
} from "../_shared/json.ts"
import { meta } from "./meta.ts"

const splitList = (value: string): Array<string> =>
  value
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.length > 0)

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return { blocks: [B.notice("error", "Paste CSV rows first.")] }
    }
    const delimiter = delimiterCharacter(values.delimiter)
    const trim = values.trim
    let parsedRows: Array<Array<string>>
    try {
      parsedRows = parseDelimited(values.text, delimiter)
    } catch (cause) {
      return {
        blocks: [
          B.notice(
            "error",
            "That CSV could not be read.",
            cause instanceof CsvParseError
              ? cause.message
              : "Check the quoted fields and try again.",
          ),
        ],
      }
    }

    const parsed = parsedRows.filter((row) => !rowIsBlank(row))
    const blankDropped = parsedRows.length - parsed.length
    if (parsed.length === 0) {
      return { blocks: [B.notice("error", "No CSV rows were found.")] }
    }
    const headerRow = parsed[0] ?? []
    const width = Math.max(...parsed.map((row) => row.length))
    const clean = (value: string): string => (trim ? value.trim() : value)
    let headers = uniqueHeaders(
      headerRow.map((cell) => clean(cell)),
      width,
    )
    let rows = parsed
      .slice(1)
      .map((row) => Array.from({ length: width }, (_, index) => clean(row[index] ?? "")))
    const inputRows = rows.length

    const renames = splitList(values.rename)
    if (renames.length > 0) {
      headers = headers.map((header, index) => renames[index] ?? header)
      headers = uniqueHeaders(headers, headers.length)
    }

    const splitColumns = new Set(splitList(values.splitColumns))
    const splitDelimiter = values.splitDelimiter
    let splitCount = 0
    if (splitColumns.size > 0 && splitDelimiter.length > 0) {
      const splitIndexes = new Set<number>()
      headers.forEach((header, index) => {
        if (splitColumns.has(header)) splitIndexes.add(index)
      })
      const widths = new Map<number, number>()
      for (const index of splitIndexes) {
        let maximum = 1
        for (const row of rows) {
          maximum = Math.max(maximum, (row[index] ?? "").split(splitDelimiter).length)
        }
        widths.set(index, maximum)
      }
      const nextHeaders: Array<string> = []
      headers.forEach((header, index) => {
        const splitWidth = widths.get(index)
        if (splitWidth === undefined) {
          nextHeaders.push(header)
        } else {
          for (let part = 0; part < splitWidth; part += 1) {
            nextHeaders.push(`${header} ${part + 1}`)
          }
        }
      })
      rows = rows.map((row) => {
        const next: Array<string> = []
        headers.forEach((_, index) => {
          const splitWidth = widths.get(index)
          if (splitWidth === undefined) {
            next.push(row[index] ?? "")
          } else {
            const parts = (row[index] ?? "").split(splitDelimiter)
            for (let part = 0; part < splitWidth; part += 1) next.push(parts[part] ?? "")
          }
        })
        return next
      })
      headers = uniqueHeaders(nextHeaders, nextHeaders.length)
      splitCount = splitIndexes.size
    }

    let emptyDropped = 0
    if (values.dropEmpty) {
      const before = rows.length
      rows = rows.filter((row) => !rowIsBlank(row))
      emptyDropped = before - rows.length
    }
    let duplicateRemoved = 0
    if (values.dedupe) {
      const seen = new Set<string>()
      rows = rows.filter((row) => {
        const key = JSON.stringify(row)
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      duplicateRemoved = inputRows - emptyDropped - rows.length
    }

    const output = toCsv([headers, ...rows], delimiter)
    return {
      primaryText: output,
      blocks: [
        B.table(headers, rows, { csvName: "cleaned.csv", title: "Cleaned rows" }),
        B.stats([
          ["Input rows", String(inputRows)],
          ["Output rows", String(rows.length)],
          ["Columns", String(headers.length)],
          ["Duplicates removed", String(duplicateRemoved)],
          ["Empty rows dropped", String(blankDropped + emptyDropped)],
          ...(splitCount > 0 ? [["Split columns", String(splitCount)] as const] : []),
        ]),
        B.code("csv", output, { fileName: "cleaned.csv" }),
      ],
    }
  },
})
