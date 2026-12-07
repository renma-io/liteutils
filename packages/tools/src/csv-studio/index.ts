import { B, defineCompute, type Result, type ValuesOf } from "@liteutils/toolkit"
import { uniqueHeaders } from "../_shared/json.ts"
import {
  capitalize,
  columnKind,
  csvText,
  findColumn,
  formatNumber,
  formatPercent,
  lowerCase,
  numberCell,
  profileColumn,
  profileColumns,
  readCsv,
  selectColumns,
  splitList,
  type CsvFailure,
  type ParsedCsv,
} from "./data.ts"
import { meta } from "./meta.ts"

type CsvValues = ValuesOf<typeof meta.fields>

const errorResult = (title: string, body?: string): Result => ({
  blocks: [B.notice("error", title, body)],
})

const failureResult = (failure: CsvFailure): Result => {
  switch (failure.kind) {
    case "empty":
      return errorResult("Paste CSV rows first.")
    case "no-rows":
      return errorResult("No CSV rows were found.")
    case "parse":
      return errorResult("That CSV could not be read.", failure.message)
  }
}

const availableColumns = (headers: ReadonlyArray<string>): string =>
  headers.length === 0 ? "The CSV has no columns." : `Available columns: ${headers.join(", ")}.`

const missingColumnsResult = (
  missing: ReadonlyArray<string>,
  headers: ReadonlyArray<string>,
): Result =>
  errorResult(
    missing.length === 1
      ? `The column “${missing[0] ?? ""}” was not found.`
      : `Some columns were not found: ${missing.map((name) => `“${name}”`).join(", ")}.`,
    availableColumns(headers),
  )

const analyzeOperation = (csv: ParsedCsv): Result => {
  const profiles = profileColumns(csv.headers, csv.rows)
  const missingCells = profiles.reduce((total, profile) => total + profile.missing, 0)
  const completeRows = csv.rows.filter((row) =>
    csv.headers.every((_, index) => (row[index] ?? "").trim().length > 0),
  ).length
  const profileHeaders = ["column", "type", "filled", "missing", "unique", "example"]
  const profileRows = profiles.map((profile) => [
    profile.header,
    profile.kind,
    String(profile.filled),
    String(profile.missing),
    String(profile.unique),
    profile.example,
  ])
  const profileCsv = csvText(profileHeaders, profileRows, csv.delimiter)
  return {
    primaryText: profileCsv,
    blocks: [
      B.stats([
        ["Rows", String(csv.rows.length)],
        ["Columns", String(csv.headers.length)],
        ["Complete rows", String(completeRows)],
        ["Missing cells", String(missingCells)],
      ]),
      B.table(profileHeaders, profileRows, {
        title: "Column profile",
        csvName: "csv-profile.csv",
      }),
      B.code("csv", profileCsv, { fileName: "csv-profile.csv" }),
    ],
  }
}

const chartOperation = (values: CsvValues, csv: ParsedCsv): Result => {
  const numericIndex =
    values.chartColumn.trim().length > 0
      ? findColumn(csv.headers, values.chartColumn)
      : csv.headers.findIndex(
          (_, index) => columnKind(csv.rows.map((row) => row[index] ?? "")) === "number",
        )
  if (numericIndex < 0) {
    return errorResult(
      values.chartColumn.trim().length > 0
        ? `The column “${values.chartColumn.trim()}” was not found.`
        : "No numeric column was found.",
      availableColumns(csv.headers),
    )
  }

  let labelIndex = -1
  if (values.chartLabel.trim().length > 0) {
    labelIndex = findColumn(csv.headers, values.chartLabel)
    if (labelIndex < 0) {
      return missingColumnsResult([values.chartLabel.trim()], csv.headers)
    }
  } else {
    labelIndex = csv.headers.findIndex((_, index) => {
      if (index === numericIndex) return false
      const kind = columnKind(csv.rows.map((row) => row[index] ?? ""))
      return kind !== "number" && kind !== "empty"
    })
  }

  const groups = new Map<string, { sum: number; count: number }>()
  const categories: Array<string> = []
  let skipped = 0
  let charted = 0
  csv.rows.forEach((row, index) => {
    const value = numberCell(row[numericIndex] ?? "")
    if (value === undefined) {
      skipped += 1
      return
    }
    const rawLabel = labelIndex === -1 ? `Row ${index + 1}` : (row[labelIndex] ?? "").trim()
    const label = rawLabel.length > 0 ? rawLabel : "(blank)"
    const group = groups.get(label)
    if (group === undefined) {
      groups.set(label, { sum: value, count: 1 })
      categories.push(label)
    } else {
      group.sum += value
      group.count += 1
    }
    charted += 1
  })

  if (charted === 0) {
    const header = csv.headers[numericIndex] ?? "the numeric column"
    return errorResult(
      `No numeric values were found in “${header}”.`,
      "Check the column choice, or fill the blank and non-numeric cells first.",
    )
  }

  const seriesValues = categories.map((label) => {
    const group = groups.get(label)
    if (group === undefined) return 0
    if (values.chartAggregate === "average") return group.sum / group.count
    if (values.chartAggregate === "count") return group.count
    return group.sum
  })
  if (values.chartType === "pie" && seriesValues.some((value) => value < 0)) {
    return errorResult(
      "A pie chart needs values of zero or more.",
      "Choose a bar or line chart, or remove the negative rows.",
    )
  }

  const numericHeader = csv.headers[numericIndex] ?? "value"
  const labelHeader = labelIndex === -1 ? "row" : (csv.headers[labelIndex] ?? "row")
  const aggregateLabel =
    values.chartAggregate === "average"
      ? "average"
      : values.chartAggregate === "count"
        ? "count"
        : "sum"
  const total = seriesValues.reduce((sum, value) => sum + value, 0)
  const totalLine =
    values.chartAggregate === "average"
      ? `Average: ${formatNumber(total / categories.length)}`
      : values.chartAggregate === "count"
        ? `Rows: ${formatNumber(total)}`
        : `Total: ${formatNumber(total)}`
  const summary = [
    `${capitalize(numericHeader)} by ${labelHeader} · ${aggregateLabel}`,
    ...categories.map((label, index) => `${label}: ${formatNumber(seriesValues[index] ?? 0)}`),
    totalLine,
    ...(skipped > 0 ? [`Skipped ${skipped} row${skipped === 1 ? "" : "s"} without a number.`] : []),
  ].join("\n")
  const seriesHeaders = [labelHeader, numericHeader]
  const seriesRows = categories.map((label, index) => [
    label,
    formatNumber(seriesValues[index] ?? 0),
  ])
  const seriesCsv = csvText(seriesHeaders, seriesRows, csv.delimiter)

  return {
    primaryText: seriesCsv,
    blocks: [
      B.chart({
        title: `${capitalize(numericHeader)} by ${labelHeader}`,
        type: values.chartType,
        categories,
        series: [{ label: capitalize(aggregateLabel), values: seriesValues }],
        format: "number",
      }),
      B.table(seriesHeaders, seriesRows, {
        title: "Chart data",
        csvName: "chart-data.csv",
      }),
      B.stats([
        ["Rows", String(csv.rows.length)],
        ["Groups", String(categories.length)],
        ["Charted", String(charted)],
        ["Skipped", String(skipped)],
      ]),
      B.text(summary, { fileName: "chart-summary.txt" }),
    ],
  }
}

const dedupeOperation = (values: CsvValues, csv: ParsedCsv): Result => {
  const requested = splitList(values.keyColumns)
  const selection =
    requested.length > 0
      ? selectColumns(csv.headers, requested)
      : { indexes: csv.headers.map((_, index) => index), missing: [] }
  if (selection.missing.length > 0) {
    return missingColumnsResult(selection.missing, csv.headers)
  }
  const keyIndexes = selection.indexes

  const groups = new Map<string, Array<number>>()
  csv.rows.forEach((row, index) => {
    const key = JSON.stringify(
      keyIndexes.map((columnIndex) => {
        const value = row[columnIndex] ?? ""
        return values.matchCase ? value : lowerCase(value)
      }),
    )
    const group = groups.get(key)
    if (group === undefined) groups.set(key, [index])
    else group.push(index)
  })

  const keep = new Set<number>()
  for (const group of groups.values()) {
    const index = values.keepRow === "first" ? group[0] : group[group.length - 1]
    if (index !== undefined) keep.add(index)
  }
  const rows = csv.rows.filter((_, index) => keep.has(index))
  const duplicateGroups = [...groups.values()].filter((group) => group.length > 1)
  const duplicateRows = duplicateGroups
    .flatMap((group) =>
      group.map((index, copy) => ({
        index,
        copy: copy + 1,
      })),
    )
    .sort((left, right) => left.index - right.index)
    .map(({ index, copy }) => [
      String(index + 1),
      String(copy),
      ...(csv.rows[index] ?? []).map((cell) => cell),
    ])
  const output = csvText(csv.headers, rows, csv.delimiter)
  const blocks: Array<Result["blocks"][number]> = [
    B.table(csv.headers, rows, { title: "Without duplicates", csvName: "deduped.csv" }),
    B.stats([
      ["Input rows", String(csv.rows.length)],
      ["Unique rows", String(rows.length)],
      ["Duplicates removed", String(csv.rows.length - rows.length)],
      ["Compared columns", String(keyIndexes.length)],
    ]),
  ]
  if (duplicateRows.length > 0) {
    blocks.push(
      B.table(["Row", "Copy", ...csv.headers], duplicateRows, {
        title: "Duplicate rows",
        csvName: "duplicates.csv",
      }),
    )
  } else {
    blocks.push(B.notice("info", "No duplicate rows were found."))
  }
  blocks.push(B.code("csv", output, { fileName: "deduped.csv" }))
  return { primaryText: output, blocks }
}

const mergeOperation = (values: CsvValues, csv: ParsedCsv): Result => {
  const requested = splitList(values.mergeColumns)
  if (requested.length < 2) {
    return errorResult(
      "Choose at least two columns to merge.",
      "List their headers, separated by commas, in the order the values should join.",
    )
  }
  const selection = selectColumns(csv.headers, requested)
  if (selection.missing.length > 0) {
    return missingColumnsResult(selection.missing, csv.headers)
  }

  const source = new Set(selection.indexes)
  const firstIndex = selection.indexes[0] ?? 0
  const lastIndex = selection.indexes[selection.indexes.length - 1] ?? firstIndex
  const insertAt = Math.min(...selection.indexes)
  const headerText = values.mergeHeader.trim()
  const firstHeader = csv.headers[firstIndex] ?? "merged"
  const lastHeader = csv.headers[lastIndex] ?? ""
  const mergedHeader = headerText.length > 0 ? headerText : `${firstHeader} ${lastHeader}`.trim()
  const mergedValues = (row: ReadonlyArray<string>): string => {
    const parts = selection.indexes.map((index) => row[index] ?? "")
    const kept = values.mergeSkipEmpty ? parts.filter((part) => part.trim().length > 0) : parts
    return kept.join(values.mergeSeparator)
  }

  const nextHeaders: Array<string> = []
  csv.headers.forEach((header, index) => {
    if (values.mergeKeepSources) {
      nextHeaders.push(header)
      if (index === lastIndex) nextHeaders.push(mergedHeader)
    } else if (index === insertAt) {
      nextHeaders.push(mergedHeader)
    } else if (!source.has(index)) {
      nextHeaders.push(header)
    }
  })
  const headers = uniqueHeaders(nextHeaders, nextHeaders.length)

  const rows = csv.rows.map((row) => {
    const next: Array<string> = []
    csv.headers.forEach((_, index) => {
      if (values.mergeKeepSources) {
        next.push(row[index] ?? "")
        if (index === lastIndex) next.push(mergedValues(row))
      } else if (index === insertAt) {
        next.push(mergedValues(row))
      } else if (!source.has(index)) {
        next.push(row[index] ?? "")
      }
    })
    return next
  })
  const output = csvText(headers, rows, csv.delimiter)
  return {
    primaryText: output,
    blocks: [
      B.table(headers, rows, { title: "Merged rows", csvName: "merged.csv" }),
      B.stats([
        ["Input rows", String(csv.rows.length)],
        ["Merged columns", String(selection.indexes.length)],
        ["New column", headers[values.mergeKeepSources ? lastIndex + 1 : insertAt] ?? mergedHeader],
        ["Output columns", String(headers.length)],
      ]),
      B.code("csv", output, { fileName: "merged.csv" }),
    ],
  }
}

const uniqueHeadersFrom = (headers: ReadonlyArray<string>): Array<string> =>
  uniqueHeaders(headers, headers.length)

const missingOperation = (values: CsvValues, csv: ParsedCsv): Result => {
  const requested = splitList(values.missingColumns)
  const selection =
    requested.length > 0
      ? selectColumns(csv.headers, requested)
      : { indexes: csv.headers.map((_, index) => index), missing: [] }
  if (selection.missing.length > 0) {
    return missingColumnsResult(selection.missing, csv.headers)
  }
  const targetIndexes = selection.indexes
  const profiles = targetIndexes.map((index) =>
    profileColumn(
      csv.headers[index] ?? `column${index + 1}`,
      csv.rows.map((row) => row[index] ?? ""),
    ),
  )
  const missingCells = profiles.reduce((total, profile) => total + profile.missing, 0)
  const affected = csv.rows
    .map((row, index) => ({
      row,
      index,
      missing: targetIndexes.filter((columnIndex) => (row[columnIndex] ?? "").trim().length === 0)
        .length,
    }))
    .filter((entry) => entry.missing > 0)
  const profileHeaders = ["column", "filled", "missing", "missing_percent", "example"]
  const profileRows = profiles.map((profile) => [
    profile.header,
    String(profile.filled),
    String(profile.missing),
    formatPercent(profile.missing, csv.rows.length),
    profile.example,
  ])
  const profileCsv = csvText(profileHeaders, profileRows, csv.delimiter)
  const profileTable = B.table(profileHeaders, profileRows, {
    title: values.missingAction === "fill" ? "Missing before filling" : "Missing by column",
    csvName: "missing-values.csv",
  })

  if (values.missingAction === "fill") {
    const rows = csv.rows.map((row) => {
      const next = [...row]
      for (const index of targetIndexes) {
        if ((next[index] ?? "").trim().length === 0) next[index] = values.fillValue
      }
      return next
    })
    const completeRows = rows.filter((row) =>
      targetIndexes.every((index) => (row[index] ?? "").trim().length > 0),
    ).length
    const output = csvText(csv.headers, rows, csv.delimiter)
    const blocks: Array<Result["blocks"][number]> = [
      B.table(csv.headers, rows, { title: "Filled rows", csvName: "filled.csv" }),
      B.stats([
        ["Rows", String(csv.rows.length)],
        ["Columns checked", String(targetIndexes.length)],
        ["Blanks filled", String(missingCells)],
        ["Complete rows", String(completeRows)],
      ]),
    ]
    if (missingCells === 0) blocks.push(B.notice("info", "No missing values were found."))
    blocks.push(profileTable, B.code("csv", output, { fileName: "filled.csv" }))
    return { primaryText: output, blocks }
  }

  const blocks: Array<Result["blocks"][number]> = [
    B.stats([
      ["Rows", String(csv.rows.length)],
      ["Columns checked", String(targetIndexes.length)],
      ["Missing cells", String(missingCells)],
      ["Complete rows", String(csv.rows.length - affected.length)],
    ]),
    profileTable,
  ]
  if (affected.length > 0) {
    blocks.push(
      B.table(
        ["Row", ...csv.headers],
        affected.map((entry) => [String(entry.index + 1), ...entry.row.map((cell) => cell)]),
        { title: "Rows with missing values", csvName: "rows-with-missing.csv" },
      ),
    )
  } else {
    blocks.push(B.notice("info", "No missing values were found."))
  }
  blocks.push(B.code("csv", profileCsv, { fileName: "missing-values.csv" }))
  return { primaryText: profileCsv, blocks }
}

const sortOperation = (values: CsvValues, csv: ParsedCsv): Result => {
  const sortIndex =
    values.sortColumn.trim().length === 0 ? -1 : findColumn(csv.headers, values.sortColumn)
  if (values.sortColumn.trim().length > 0 && sortIndex < 0) {
    return missingColumnsResult([values.sortColumn.trim()], csv.headers)
  }
  const filterIndex =
    values.filterColumn.trim().length === 0 ? -1 : findColumn(csv.headers, values.filterColumn)
  if (values.filterColumn.trim().length > 0 && filterIndex < 0) {
    return missingColumnsResult([values.filterColumn.trim()], csv.headers)
  }

  const filterValue = values.filterCaseSensitive
    ? values.filterValue.trim()
    : lowerCase(values.filterValue.trim())
  const matches = (cell: string): boolean => {
    const value = values.filterCaseSensitive ? cell : lowerCase(cell)
    switch (values.filterMode) {
      case "contains":
        return value.includes(filterValue)
      case "equals":
        return value === filterValue
      case "not-equals":
        return value !== filterValue
      case "empty":
        return cell.trim().length === 0
      case "not-empty":
        return cell.trim().length > 0
    }
  }
  const filtered =
    filterIndex === -1 ? [...csv.rows] : csv.rows.filter((row) => matches(row[filterIndex] ?? ""))
  const direction = values.sortDirection === "asc" ? 1 : -1
  const ordered =
    sortIndex === -1
      ? filtered
      : filtered
          .map((row, index) => ({ row, index }))
          .sort((left, right) => {
            if (values.sortNumeric) {
              const leftNumber = numberCell(left.row[sortIndex] ?? "")
              const rightNumber = numberCell(right.row[sortIndex] ?? "")
              if (leftNumber === undefined && rightNumber === undefined) {
                return left.index - right.index
              }
              if (leftNumber === undefined) return 1
              if (rightNumber === undefined) return -1
              if (leftNumber === rightNumber) return left.index - right.index
              return (leftNumber < rightNumber ? -1 : 1) * direction
            }
            const leftText = lowerCase(left.row[sortIndex] ?? "")
            const rightText = lowerCase(right.row[sortIndex] ?? "")
            if (leftText === rightText) return left.index - right.index
            return (leftText < rightText ? -1 : 1) * direction
          })
          .map((entry) => entry.row)

  const output = csvText(csv.headers, ordered, csv.delimiter)
  const sortLabel =
    sortIndex === -1
      ? "Input order"
      : `${csv.headers[sortIndex] ?? "column"} ${values.sortDirection === "asc" ? "ascending" : "descending"}`
  const filterLabel =
    filterIndex === -1
      ? "None"
      : `${csv.headers[filterIndex] ?? "column"} ${values.filterMode.replaceAll("-", " ")}`
  return {
    primaryText: output,
    blocks: [
      B.table(csv.headers, ordered, { title: "Filtered and sorted rows", csvName: "sorted.csv" }),
      B.stats([
        ["Input rows", String(csv.rows.length)],
        ["Output rows", String(ordered.length)],
        ["Filtered out", String(csv.rows.length - ordered.length)],
        ["Sort", sortLabel],
        ["Filter", filterLabel],
      ]),
      B.code("csv", output, { fileName: "sorted.csv" }),
    ],
  }
}

const splitOperation = (values: CsvValues, csv: ParsedCsv): Result => {
  const splitIndex =
    values.splitColumn.trim().length === 0 ? 0 : findColumn(csv.headers, values.splitColumn)
  if (splitIndex < 0) {
    return missingColumnsResult([values.splitColumn.trim()], csv.headers)
  }
  if (values.splitOn.length === 0) {
    return errorResult(
      "Enter the text to split on.",
      "The separator is matched inside the chosen cells exactly as written.",
    )
  }
  const partsByRow = csv.rows.map((row) => (row[splitIndex] ?? "").split(values.splitOn))
  const width = Math.max(1, ...partsByRow.map((parts) => parts.length))
  const rawHeaders = csv.headers.flatMap((header, index) =>
    index === splitIndex
      ? Array.from({ length: width }, (_, part) => `${header} ${part + 1}`)
      : [header],
  )
  const headers = uniqueHeadersFrom(rawHeaders)
  const rows = csv.rows.map((row, rowIndex) => {
    const parts = partsByRow[rowIndex] ?? []
    const next: Array<string> = []
    csv.headers.forEach((_, index) => {
      if (index === splitIndex) {
        for (let part = 0; part < width; part += 1) next.push(parts[part] ?? "")
      } else {
        next.push(row[index] ?? "")
      }
    })
    return next
  })
  const output = csvText(headers, rows, csv.delimiter)
  return {
    primaryText: output,
    blocks: [
      B.table(headers, rows, { title: "Split rows", csvName: "split.csv" }),
      B.stats([
        ["Input rows", String(csv.rows.length)],
        ["Split column", csv.headers[splitIndex] ?? "column"],
        ["Parts", String(width)],
        ["Output columns", String(headers.length)],
      ]),
      B.code("csv", output, { fileName: "split.csv" }),
    ],
  }
}

export default defineCompute(meta, {
  compute: (values) => {
    const outcome = readCsv(values.text, values.delimiter, values.trim)
    if (!outcome.ok) return failureResult(outcome.failure)
    switch (values.operation) {
      case "analyze":
        return analyzeOperation(outcome.csv)
      case "chart":
        return chartOperation(values, outcome.csv)
      case "dedupe":
        return dedupeOperation(values, outcome.csv)
      case "merge":
        return mergeOperation(values, outcome.csv)
      case "missing":
        return missingOperation(values, outcome.csv)
      case "sort":
        return sortOperation(values, outcome.csv)
      case "split":
        return splitOperation(values, outcome.csv)
    }
  },
})
