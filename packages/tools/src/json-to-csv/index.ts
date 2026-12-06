import { B, defineCompute } from "@liteutils/toolkit"
import { delimiterCharacter, flattenJson, parseJson, toCsv } from "../_shared/json.ts"
import { meta } from "./meta.ts"

export default defineCompute(meta, {
  compute: (values) => {
    if (values.text.trim().length === 0) {
      return { blocks: [B.notice("error", "Paste a JSON array first.")] }
    }
    const parsed = parseJson(values.text)
    if (!parsed.ok) {
      return { blocks: [B.notice("error", "That JSON could not be read.", parsed.message)] }
    }
    const rows = Array.isArray(parsed.value) ? parsed.value : [parsed.value]
    if (rows.length === 0) {
      return { blocks: [B.notice("error", "The JSON array is empty. Add at least one row.")] }
    }
    const delimiter = delimiterCharacter(values.delimiter)
    const flattened = rows.map((row) => {
      const cells = new Map<string, string>()
      flattenJson(row, "", cells)
      return cells
    })
    const columns: Array<string> = []
    const seen = new Set<string>()
    for (const row of flattened) {
      for (const key of row.keys()) {
        if (!seen.has(key)) {
          seen.add(key)
          columns.push(key)
        }
      }
    }
    if (columns.length === 0) {
      return { blocks: [B.notice("error", "No columns were found in this JSON.")] }
    }
    const output = [
      columns,
      ...flattened.map((row) => columns.map((column) => row.get(column) ?? "")),
    ]
    const csv = toCsv(output, delimiter)

    return {
      primaryText: csv,
      blocks: [
        B.code("csv", csv, { fileName: "data.csv" }),
        B.stats([
          ["Rows", String(rows.length)],
          ["Columns", String(columns.length)],
        ]),
      ],
    }
  },
})
