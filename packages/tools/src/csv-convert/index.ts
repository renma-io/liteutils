import { B, defineCompute, fmt, type Result, type ValuesOf } from "@liteutils/toolkit"
import { delimiterLabel, formatCsv, parseCsv, validateRows } from "./csv.ts"
import { meta } from "./meta.ts"

type CsvConvertValues = ValuesOf<typeof meta.fields>

const failure = (message: string): Result => ({
  blocks: [B.notice("error", "That CSV could not be read.", message)],
  primaryText: message,
})

const convert = (values: CsvConvertValues): Result => {
  const parsed = parseCsv(values.text, values.from)
  if (!parsed.ok) return failure(parsed.message)
  const output = formatCsv(parsed.rows, values.to, values.quote, values.lineEnding)
  const dataRows = Math.max(0, parsed.rows.length - 1)
  const columns = parsed.rows[0]?.length ?? 0
  const extension = values.to === "tab" ? "tsv" : "csv"
  const name = `converted.${extension}`
  return {
    primaryText: output,
    blocks: [
      B.code("csv", output, { fileName: name }),
      B.stats([
        ["Rows", String(dataRows)],
        ["Columns", String(columns)],
        ["From", delimiterLabel(parsed.delimiter)],
        ["To", delimiterLabel(values.to)],
        ["Output", `${name} · ${fmt.bytes(new TextEncoder().encode(output).length)}`],
      ]),
    ],
  }
}

const validate = (values: CsvConvertValues): Result => {
  const parsed = parseCsv(values.text, values.from)
  if (!parsed.ok) return failure(parsed.message)
  const report = validateRows(parsed.rows)
  const issues: Array<readonly [string, string, string]> = []
  for (const item of report.ragged.slice(0, 100)) {
    issues.push([`Row ${item.row}`, `${item.columns} of ${report.columns} columns`, "Ragged row"])
  }
  for (const row of report.blankRows.slice(0, 50)) {
    issues.push([`Row ${row}`, "0 of " + String(report.columns) + " columns", "Blank row"])
  }
  for (const name of report.duplicateHeaders.slice(0, 50)) {
    issues.push(["Header", name, "Duplicate column name"])
  }
  for (const column of report.blankHeaders.slice(0, 50)) {
    issues.push(["Header", `Column ${column}`, "Blank column name"])
  }
  const capped = report.ragged.length > 100 || report.blankRows.length > 50 || issues.length > 150
  const rows = issues.slice(0, 150)
  const summary = `Valid CSV: ${report.dataRows} data rows, ${report.columns} columns, ${delimiterLabel(parsed.delimiter)} delimiter.`
  const problems = issues.length
  const answer =
    problems === 0
      ? B.notice("info", "Valid CSV", summary)
      : B.notice(
          "warn",
          `${problems} thing${problems === 1 ? "" : "s"} to check`,
          `The rows are readable, but the issues below may change how a spreadsheet reads them.${capped ? " The list is capped." : ""}`,
        )
  const text =
    problems === 0
      ? summary
      : [
          `CSV issues in ${values.text.trim().length} characters:`,
          ...issues.map(([where, detail, issue]) => `${where}: ${detail} — ${issue}`),
          ...(capped ? ["The issue list is capped."] : []),
        ].join("\n")
  return {
    primaryText: text,
    blocks: [
      answer,
      B.stats([
        ["Data rows", String(report.dataRows)],
        ["Columns", String(report.columns)],
        ["Delimiter", delimiterLabel(parsed.delimiter)],
        ["Issues", String(problems)],
      ]),
      ...(rows.length === 0
        ? []
        : [
            B.table(
              ["Row", "Columns", "Issue"],
              rows.map((row) => [...row]),
              {
                title: "Issues",
                csvName: "csv-issues.csv",
              },
            ),
          ]),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => (values.mode === "validate" ? validate(values) : convert(values)),
})
