import { B, defineCompute } from "@liteutils/toolkit"
import {
  CsvParseError,
  delimiterCharacter,
  inferCsvValue,
  parseDelimited,
  rowIsBlank,
  uniqueHeaders,
} from "../_shared/json.ts"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return { blocks: [B.notice("error", "Paste CSV rows first.")] }
    }
    let parsed: Array<Array<string>>
    try {
      parsed = parseDelimited(values.text, delimiterCharacter(values.delimiter)).filter(
        (row) => !rowIsBlank(row),
      )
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
    if (parsed.length === 0) {
      return { blocks: [B.notice("error", "No CSV rows were found.")] }
    }
    const headerRow = parsed[0] ?? []
    const width = Math.max(...parsed.map((row) => row.length))
    const headers = uniqueHeaders(headerRow, width)
    const records = parsed.slice(1).map((row) => {
      const record: Record<string, unknown> = {}
      headers.forEach((header, index) => {
        const raw = row[index] ?? ""
        record[header] = values.inferTypes ? inferCsvValue(raw) : raw
      })
      return record
    })
    const output = JSON.stringify(records, null, 2)

    return {
      primaryText: output,
      blocks: [
        B.code("json", output, { fileName: "data.json" }),
        B.stats([
          ["Rows", String(records.length)],
          ["Columns", String(headers.length)],
          ["Types", values.inferTypes ? "Inferred" : "Text"],
        ]),
      ],
    }
  },
})
