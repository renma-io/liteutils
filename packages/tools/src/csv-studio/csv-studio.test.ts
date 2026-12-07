import { describe, expect, it } from "vitest"
import type {
  Block,
  ChartBlock,
  CodeBlock,
  NoticeBlock,
  Preset,
  Result,
  StatsBlock,
  TableBlock,
  TextBlock,
  ValuesOf,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import { CsvParseError, parseDelimited, uniqueHeaders } from "../_shared/json.ts"
import definition from "./index.ts"
import { CSV_STUDIO_SAMPLES, EXPECTED_PRESET_SLUGS, meta } from "./meta.ts"

type CsvValues = ValuesOf<typeof meta.fields>

const presets = meta.presets as ReadonlyArray<Preset<CsvValues>>

const blockOf = <B extends Block>(blocks: Result["blocks"], kind: B["kind"]): B => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as B
}

const preset = (slug: string): Preset<CsvValues> => {
  const found = presets.find((candidate) => candidate.slug === slug)
  if (found === undefined) throw new Error(`missing preset ${slug}`)
  return found
}

const ANALYZE_PROFILE = [
  "column,type,filled,missing,unique,example",
  "name,text,4,0,4,Ada Lovelace",
  "role,text,4,0,4,Engineer",
  "score,number,3,1,3,98",
  "joined,date,3,1,3,2024-01-05",
].join("\n")

const CHART_SERIES = ["month,revenue", "Jan,120", "Feb,90", "Mar,150", "Apr,110"].join("\n")

const DEDUPED = [
  "name,email,plan",
  "Ada Lovelace,ada@example.com,Pro",
  "Grace Hopper,grace@example.com,Team",
  "Alan Turing,alan@example.com,Pro",
].join("\n")

const MERGED = [
  "full name,city",
  "Ada Lovelace,London",
  "Grace Hopper,New York",
  "Alan Turing,Manchester",
].join("\n")

const MISSING_PROFILE = [
  "column,filled,missing,missing_percent,example",
  "name,4,0,0%,Ada Lovelace",
  "email,3,1,25%,ada@example.com",
  "phone,2,2,50%,555-0100",
  "city,3,1,25%,London",
].join("\n")

const SORTED = [
  "name,team,score,city",
  "Ada Lovelace,Alpha,98,London",
  "Katherine Johnson,Alpha,97,Hampton",
  "Alan Turing,Alpha,92,Manchester",
].join("\n")

const SPLIT = [
  "name,tags 1,tags 2,tags 3,city",
  "Ada Lovelace,math,writing,,London",
  "Grace Hopper,compilers,,,New York",
  "Alan Turing,logic,cryptography,ai,Manchester",
].join("\n")

const names = [
  "CSV Analyzer",
  "CSV Charts",
  "Duplicate Row Finder",
  "Column Merger",
  "Missing Value Analyzer",
  "Sort & Filter Data",
  "Column Splitter",
  "CSV Studio",
]

describe("csv-studio contracts", () => {
  it("ships exactly the eight inventory presets with original copy", () => {
    expect(meta).toMatchObject({
      id: "csv-studio",
      kind: "compute",
      layout: "split-text",
      icon: "table",
      output: "csv",
      accepts: ["csv", "text"],
    })
    expect(presets.map((item) => item.slug)).toEqual(EXPECTED_PRESET_SLUGS)
    expect(presets.map((item) => item.name)).toEqual(names)

    for (const item of presets) {
      expect(item.category).toBe("data")
      expect(item.alsoIn ?? []).toEqual([])
      expect(item.description.length).toBeGreaterThanOrEqual(20)
      expect(item.description.length).toBeLessThanOrEqual(120)
      expect(item.keywords.length).toBeGreaterThanOrEqual(3)
      expect(item.copy.faq.length).toBeGreaterThanOrEqual(2)
      expect(item.copy.howTo).toHaveLength(3)
      expect(item.copy.example?.length ?? 0).toBeGreaterThan(10)
    }
  })

  it("keeps the seven operation locks and leaves the studio selector open", () => {
    const locks: Readonly<Record<string, string | undefined>> = {
      "csv-analyzer": "analyze",
      "csv-chart": "chart",
      "csv-duplicates": "dedupe",
      "csv-merge-columns": "merge",
      "csv-missing": "missing",
      "csv-sort-filter": "sort",
      "csv-split-column": "split",
      "csv-studio": undefined,
    }
    for (const item of presets) {
      const operation = locks[item.slug]
      if (operation === undefined) {
        expect(item.locked).toBeUndefined()
      } else {
        expect(item.locked).toEqual({ operation })
      }
    }
  })

  it("pins every field default and the exact preset starting values", () => {
    const defaults = Object.fromEntries(
      Object.entries(meta.fields).map(([key, field]) => [key, field.default]),
    )
    expect(defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.studio,
      delimiter: ",",
      operation: "analyze",
      trim: true,
      keyColumns: "",
      keepRow: "first",
      matchCase: true,
      mergeColumns: "",
      mergeHeader: "",
      mergeSeparator: " ",
      mergeKeepSources: false,
      mergeSkipEmpty: true,
      missingColumns: "",
      missingAction: "report",
      fillValue: "0",
      chartColumn: "",
      chartLabel: "",
      chartType: "bar",
      chartAggregate: "sum",
      sortColumn: "",
      sortDirection: "asc",
      sortNumeric: false,
      filterColumn: "",
      filterMode: "contains",
      filterValue: "",
      filterCaseSensitive: false,
      splitColumn: "",
      splitOn: "|",
    })

    expect(preset("csv-analyzer").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.analyze,
      operation: "analyze",
    })
    expect(preset("csv-chart").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.chart,
      operation: "chart",
      chartColumn: "revenue",
      chartLabel: "month",
      chartType: "bar",
      chartAggregate: "sum",
    })
    expect(preset("csv-duplicates").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.dedupe,
      operation: "dedupe",
      keyColumns: "email",
      keepRow: "first",
      matchCase: false,
    })
    expect(preset("csv-merge-columns").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.merge,
      operation: "merge",
      mergeColumns: "first,last",
      mergeHeader: "full name",
      mergeSeparator: " ",
      mergeKeepSources: false,
      mergeSkipEmpty: true,
    })
    expect(preset("csv-missing").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.missing,
      operation: "missing",
      missingColumns: "",
      missingAction: "report",
      fillValue: "0",
    })
    expect(preset("csv-sort-filter").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.sort,
      operation: "sort",
      sortColumn: "score",
      sortDirection: "desc",
      sortNumeric: true,
      filterColumn: "team",
      filterMode: "equals",
      filterValue: "Alpha",
      filterCaseSensitive: false,
    })
    expect(preset("csv-split-column").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.split,
      operation: "split",
      splitColumn: "tags",
      splitOn: "|",
    })
    expect(preset("csv-studio").defaults).toEqual({
      text: CSV_STUDIO_SAMPLES.studio,
      operation: "analyze",
    })
  })

  it("shows operation options only on their own operation", () => {
    const groups: ReadonlyArray<readonly [keyof typeof meta.fields, string]> = [
      ["keyColumns", "dedupe"],
      ["keepRow", "dedupe"],
      ["matchCase", "dedupe"],
      ["mergeColumns", "merge"],
      ["mergeHeader", "merge"],
      ["mergeSeparator", "merge"],
      ["mergeKeepSources", "merge"],
      ["mergeSkipEmpty", "merge"],
      ["missingColumns", "missing"],
      ["missingAction", "missing"],
      ["fillValue", "missing"],
      ["chartColumn", "chart"],
      ["chartLabel", "chart"],
      ["chartType", "chart"],
      ["chartAggregate", "chart"],
      ["sortColumn", "sort"],
      ["sortDirection", "sort"],
      ["sortNumeric", "sort"],
      ["filterColumn", "sort"],
      ["filterMode", "sort"],
      ["filterValue", "sort"],
      ["filterCaseSensitive", "sort"],
      ["splitColumn", "split"],
      ["splitOn", "split"],
    ]
    for (const [field, operation] of groups) {
      expect(meta.fields[field]?.visibleWhen).toEqual({ field: "operation", is: [operation] })
    }
  })

  it("runs every preset from its defaults without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(8)
    const bySlug = new Map(presets.map((item, index) => [item.slug, results[index]]))
    expect(bySlug.get("csv-analyzer")?.primaryText).toBe(ANALYZE_PROFILE)
    expect(bySlug.get("csv-chart")?.primaryText).toBe(CHART_SERIES)
    expect(bySlug.get("csv-duplicates")?.primaryText).toBe(DEDUPED)
    expect(bySlug.get("csv-merge-columns")?.primaryText).toBe(MERGED)
    expect(bySlug.get("csv-missing")?.primaryText).toBe(MISSING_PROFILE)
    expect(bySlug.get("csv-sort-filter")?.primaryText).toBe(SORTED)
    expect(bySlug.get("csv-split-column")?.primaryText).toBe(SPLIT)
    expect(bySlug.get("csv-studio")?.primaryText).toContain(
      "column,type,filled,missing,unique,example",
    )
  })
})

describe("csv-studio parsing", () => {
  it("keeps quoted delimiters, CRLF, BOM, Unicode and empty quoted cells", () => {
    const rows = parseDelimited('\uFEFFa,b\r\n"x, y","line\nbreak"\r\n"",Zoë', ",")
    expect(rows).toEqual([
      ["a", "b"],
      ["x, y", "line\nbreak"],
      ["", "Zoë"],
    ])
    expect(parseDelimited('a,""', ",")).toEqual([["a", ""]])
    expect(parseDelimited('""', ",")).toEqual([[""]])
    expect(parseDelimited("名字,emoji\n李雷,😀", ",")).toEqual([
      ["名字", "emoji"],
      ["李雷", "😀"],
    ])
  })

  it("reports an unclosed quote instead of reading a broken row", () => {
    expect(() => parseDelimited('a,b\n"unclosed', ",")).toThrow(CsvParseError)
    expect(() => parseDelimited('a,b\n"unclosed', ",")).toThrow(
      "The CSV has an unclosed quoted field. Add the closing quote.",
    )
  })

  it("de-duplicates repeated and blank headers in order", () => {
    expect(uniqueHeaders(["name", "name", "Name"], 4)).toEqual([
      "name",
      "name_2",
      "Name",
      "column4",
    ])
    expect(uniqueHeaders(["", "a", "a"], 3)).toEqual(["column1", "a", "a_2"])
  })

  it("reports empty input, blank rows and malformed CSV as notices", () => {
    expect(computeWith(definition, { text: "   " }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste CSV rows first.",
    })
    expect(computeWith(definition, { text: ",,\n,," }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No CSV rows were found.",
    })
    expect(computeWith(definition, { text: 'a,b\n"unclosed' }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That CSV could not be read.",
      body: "The CSV has an unclosed quoted field. Add the closing quote.",
    })
  })

  it("preserves Unicode values and quoted commas through the profile output", () => {
    const quoted = computeWith(definition, {
      text: 'name,note\nAda,"hello, world"\nGrace,"line\nbreak"',
      operation: "analyze",
    })
    expect(quoted.primaryText).toContain('note,text,2,0,2,"hello, world"')

    const unicode = computeWith(definition, {
      text: "名字,城市\n李雷,北京\nZoë,Paris",
      operation: "analyze",
    })
    expect(unicode.primaryText).toContain("名字,text,2,0,2,李雷")
    expect(unicode.primaryText).toContain("城市,text,2,0,2,北京")
  })

  it("renames duplicate headers before profiling or splitting", () => {
    const result = computeWith(definition, {
      text: "name,name,Name\nAda,1,2",
      operation: "analyze",
    })
    expect(result.primaryText).toBe(
      [
        "column,type,filled,missing,unique,example",
        "name,text,1,0,1,Ada",
        "name_2,number,1,0,1,1",
        "Name,number,1,0,1,2",
      ].join("\n"),
    )
  })
})

describe("csv-studio analyze", () => {
  it("profiles types, fills, unique values and complete rows", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.analyze,
      operation: "analyze",
    })
    expect(result.primaryText).toBe(ANALYZE_PROFILE)
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Rows", value: "4" },
      { label: "Columns", value: "4" },
      { label: "Complete rows", value: "2" },
      { label: "Missing cells", value: "2" },
    ])
    const table = blockOf<TableBlock>(result.blocks, "table")
    expect(table.columns).toEqual([
      { label: "column" },
      { label: "type" },
      { label: "filled" },
      { label: "missing" },
      { label: "unique" },
      { label: "example" },
    ])
    expect(table.rows).toEqual([
      ["name", "text", "4", "0", "4", "Ada Lovelace"],
      ["role", "text", "4", "0", "4", "Engineer"],
      ["score", "number", "3", "1", "3", "98"],
      ["joined", "date", "3", "1", "3", "2024-01-05"],
    ])
    expect(blockOf<CodeBlock>(result.blocks, "code")).toMatchObject({
      language: "csv",
      code: ANALYZE_PROFILE,
      fileName: "csv-profile.csv",
    })
  })

  it("classifies booleans, empty columns and mixed values deterministically", () => {
    const result = computeWith(definition, {
      text: "flag,blank,mixed\nTRUE,,1\nfalse,,two",
      operation: "analyze",
    })
    expect(result.primaryText).toBe(
      [
        "column,type,filled,missing,unique,example",
        "flag,boolean,2,0,2,TRUE",
        "blank,empty,0,2,0,",
        "mixed,text,2,0,2,1",
      ].join("\n"),
    )
  })
})

describe("csv-studio chart", () => {
  it("builds a local chart block and a CSV series from the default month table", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.chart,
      operation: "chart",
      chartColumn: "revenue",
      chartLabel: "month",
      chartType: "bar",
      chartAggregate: "sum",
    })
    expect(result.primaryText).toBe(CHART_SERIES)
    expect(blockOf<ChartBlock>(result.blocks, "chart")).toMatchObject({
      kind: "chart",
      title: "Revenue by month",
      type: "bar",
      categories: ["Jan", "Feb", "Mar", "Apr"],
      series: [{ label: "Sum", values: [120, 90, 150, 110] }],
      format: "number",
    })
    const summary = blockOf<TextBlock>(result.blocks, "text")
    expect(summary.text).toBe(
      ["Revenue by month · sum", "Jan: 120", "Feb: 90", "Mar: 150", "Apr: 110", "Total: 470"].join(
        "\n",
      ),
    )
    expect(blockOf<TableBlock>(result.blocks, "table").rows).toEqual([
      ["Jan", "120"],
      ["Feb", "90"],
      ["Mar", "150"],
      ["Apr", "110"],
    ])
  })

  it("aggregates repeated labels, skips blank numbers and counts them", () => {
    const result = computeWith(definition, {
      text: "month,value\nJan,1\nJan,3\nFeb,\nFeb,5",
      operation: "chart",
      chartColumn: "value",
      chartLabel: "month",
      chartType: "line",
      chartAggregate: "average",
    })
    expect(result.primaryText).toBe(["month,value", "Jan,2", "Feb,5"].join("\n"))
    expect(blockOf<ChartBlock>(result.blocks, "chart")).toMatchObject({
      type: "line",
      categories: ["Jan", "Feb"],
      series: [{ label: "Average", values: [2, 5] }],
    })
    expect(blockOf<TextBlock>(result.blocks, "text").text).toContain(
      "Skipped 1 row without a number.",
    )
  })

  it("picks the first numeric column and first text label when names are blank", () => {
    const result = computeWith(definition, {
      text: "city,score,notes\nLondon,10,a\nParis,20,b",
      operation: "chart",
    })
    expect(blockOf<ChartBlock>(result.blocks, "chart")).toMatchObject({
      title: "Score by city",
      categories: ["London", "Paris"],
      series: [{ label: "Sum", values: [10, 20] }],
    })
  })

  it("counts rows and rejects a negative pie", () => {
    const counted = computeWith(definition, {
      text: "month,value\nJan,1\nJan,3\nFeb,5",
      operation: "chart",
      chartColumn: "value",
      chartLabel: "month",
      chartAggregate: "count",
    })
    expect(blockOf<ChartBlock>(counted.blocks, "chart").series[0]?.values).toEqual([2, 1])

    const pie = computeWith(definition, {
      text: "month,value\nJan,-1\nFeb,2",
      operation: "chart",
      chartColumn: "value",
      chartLabel: "month",
      chartType: "pie",
    })
    expect(pie.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "A pie chart needs values of zero or more.",
    })
  })

  it("reports missing columns and non-numeric columns", () => {
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.chart,
        operation: "chart",
        chartColumn: "profit",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The column “profit” was not found.",
    })
    expect(
      computeWith(definition, {
        text: "month,note\nJan,plain",
        operation: "chart",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "No numeric column was found.",
    })
  })
})

describe("csv-studio dedupe", () => {
  it("finds duplicate keys, keeps the first row and lists every copy", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.dedupe,
      operation: "dedupe",
      keyColumns: "email",
      matchCase: false,
      keepRow: "first",
    })
    expect(result.primaryText).toBe(DEDUPED)
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Input rows", value: "5" },
      { label: "Unique rows", value: "3" },
      { label: "Duplicates removed", value: "2" },
      { label: "Compared columns", value: "1" },
    ])
    const table = blockOf<TableBlock>(result.blocks, "table")
    expect(table.csvName).toBe("deduped.csv")
    const duplicate = result.blocks.find(
      (block): block is TableBlock => block.kind === "table" && block.title === "Duplicate rows",
    )
    expect(duplicate?.rows).toEqual([
      ["1", "1", "Ada Lovelace", "ada@example.com", "Pro"],
      ["2", "1", "Grace Hopper", "grace@example.com", "Team"],
      ["3", "2", "Ada Lovelace", "ada@example.com", "Pro"],
      ["5", "2", "Grace Hopper", "grace@example.com", "Team"],
    ])
  })

  it("keeps the last occurrence and compares case-insensitively", () => {
    const text = "name,email\nAda,ADA@example.com\nGrace,grace@example.com\nAda,ada@example.com"
    expect(
      computeWith(definition, {
        text,
        operation: "dedupe",
        keyColumns: "email",
        matchCase: false,
        keepRow: "last",
      }).primaryText,
    ).toBe(["name,email", "Grace,grace@example.com", "Ada,ada@example.com"].join("\n"))
  })

  it("compares every cell when the key is blank and reports a clean table", () => {
    const result = computeWith(definition, {
      text: "a,b\n1,2\n1,2\n3,4",
      operation: "dedupe",
    })
    expect(result.primaryText).toBe(["a,b", "1,2", "3,4"].join("\n"))

    const clean = computeWith(definition, { text: "a,b\n1,2\n3,4", operation: "dedupe" })
    expect(clean.primaryText).toBe(["a,b", "1,2", "3,4"].join("\n"))
    expect(
      clean.blocks.some(
        (block): block is NoticeBlock =>
          block.kind === "notice" &&
          block.tone === "info" &&
          block.title === "No duplicate rows were found.",
      ),
    ).toBe(true)
  })

  it("rejects an unknown key column", () => {
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.dedupe,
        operation: "dedupe",
        keyColumns: "phone",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The column “phone” was not found.",
    })
  })
})

describe("csv-studio merge", () => {
  it("merges the selected columns and replaces their source headers", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.merge,
      operation: "merge",
      mergeColumns: "first,last",
      mergeHeader: "full name",
      mergeSeparator: " ",
      mergeKeepSources: false,
      mergeSkipEmpty: true,
    })
    expect(result.primaryText).toBe(MERGED)
    expect(blockOf<TableBlock>(result.blocks, "table").columns).toEqual([
      { label: "full name" },
      { label: "city" },
    ])
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Input rows", value: "3" },
      { label: "Merged columns", value: "2" },
      { label: "New column", value: "full name" },
      { label: "Output columns", value: "2" },
    ])
  })

  it("keeps sources, skips empty parts and derives a header from the sources", () => {
    const result = computeWith(definition, {
      text: "first,last\nAda,\nGrace,Hopper",
      operation: "merge",
      mergeColumns: "first, last",
      mergeHeader: "",
      mergeSeparator: " / ",
      mergeKeepSources: true,
      mergeSkipEmpty: true,
    })
    expect(result.primaryText).toBe(
      ["first,last,first last", "Ada,,Ada", "Grace,Hopper,Grace / Hopper"].join("\n"),
    )
    const stats = blockOf<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "New column", value: "first last" })
    expect(stats.items).toContainEqual({ label: "Output columns", value: "3" })
  })

  it("joins empty parts when skipping is off", () => {
    const result = computeWith(definition, {
      text: "first,last\nAda,",
      operation: "merge",
      mergeColumns: "first,last",
      mergeHeader: "name",
      mergeSeparator: "/",
      mergeSkipEmpty: false,
    })
    expect(result.primaryText).toBe("name\nAda/")
  })

  it("requires two columns and known headers", () => {
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.merge,
        operation: "merge",
        mergeColumns: "first",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Choose at least two columns to merge.",
    })
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.merge,
        operation: "merge",
        mergeColumns: "first,middle",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The column “middle” was not found.",
    })
  })
})

describe("csv-studio missing values", () => {
  it("reports missing cells, percentages and complete rows", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.missing,
      operation: "missing",
      missingAction: "report",
    })
    expect(result.primaryText).toBe(MISSING_PROFILE)
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Rows", value: "4" },
      { label: "Columns checked", value: "4" },
      { label: "Missing cells", value: "4" },
      { label: "Complete rows", value: "1" },
    ])
    const rows = result.blocks.find(
      (block): block is TableBlock =>
        block.kind === "table" && block.title === "Rows with missing values",
    )
    expect(rows?.rows).toEqual([
      ["1", "Ada Lovelace", "ada@example.com", "", "London"],
      ["2", "Grace Hopper", "", "555-0100", "New York"],
      ["3", "Alan Turing", "alan@example.com", "", ""],
    ])
  })

  it("fills only the checked columns", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.missing,
      operation: "missing",
      missingColumns: "phone",
      missingAction: "fill",
      fillValue: "n/a",
    })
    expect(result.primaryText).toBe(
      [
        "name,email,phone,city",
        "Ada Lovelace,ada@example.com,n/a,London",
        "Grace Hopper,,555-0100,New York",
        "Alan Turing,alan@example.com,n/a,",
        "Katherine Johnson,katherine@example.com,555-0102,Hampton",
      ].join("\n"),
    )
    const stats = blockOf<StatsBlock>(result.blocks, "stats")
    expect(stats.items).toContainEqual({ label: "Blanks filled", value: "2" })
    expect(stats.items).toContainEqual({ label: "Complete rows", value: "4" })
  })

  it("fills every checked column and flags a clean input", () => {
    const result = computeWith(definition, {
      text: "name,email,phone,city\nAda,ada@example.com,,London",
      operation: "missing",
      missingAction: "fill",
      fillValue: "0",
    })
    expect(result.primaryText).toBe("name,email,phone,city\nAda,ada@example.com,0,London")

    const clean = computeWith(definition, {
      text: "name,email\nAda,ada@example.com",
      operation: "missing",
      missingAction: "fill",
    })
    expect(
      clean.blocks.some(
        (block): block is NoticeBlock =>
          block.kind === "notice" && block.title === "No missing values were found.",
      ),
    ).toBe(true)
  })

  it("rejects an unknown checked column", () => {
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.missing,
        operation: "missing",
        missingColumns: "fax",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The column “fax” was not found.",
    })
  })
})

describe("csv-studio sort and filter", () => {
  it("filters first, then sorts numbers high to low", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.sort,
      operation: "sort",
      filterColumn: "team",
      filterMode: "equals",
      filterValue: "Alpha",
      filterCaseSensitive: false,
      sortColumn: "score",
      sortDirection: "desc",
      sortNumeric: true,
    })
    expect(result.primaryText).toBe(SORTED)
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Input rows", value: "4" },
      { label: "Output rows", value: "3" },
      { label: "Filtered out", value: "1" },
      { label: "Sort", value: "score descending" },
      { label: "Filter", value: "team equals" },
    ])
  })

  it("sorts text case-insensitively and supports not-equals", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.sort,
      operation: "sort",
      filterColumn: "team",
      filterMode: "not-equals",
      filterValue: "Beta",
      sortColumn: "name",
      sortNumeric: false,
      sortDirection: "asc",
    })
    expect(result.primaryText).toBe(
      [
        "name,team,score,city",
        "Ada Lovelace,Alpha,98,London",
        "Alan Turing,Alpha,92,Manchester",
        "Katherine Johnson,Alpha,97,Hampton",
      ].join("\n"),
    )
  })

  it("supports contains and empty filters without a sort", () => {
    const contains = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.sort,
      operation: "sort",
      filterColumn: "team",
      filterMode: "contains",
      filterValue: "alph",
    })
    expect((contains.primaryText ?? "").split("\n")).toHaveLength(4)

    const empty = computeWith(definition, {
      text: "name,note\nAda,\nGrace,hello",
      operation: "sort",
      filterColumn: "note",
      filterMode: "empty",
    })
    expect(empty.primaryText).toBe("name,note\nAda,")
    expect(blockOf<StatsBlock>(empty.blocks, "stats").items).toContainEqual({
      label: "Sort",
      value: "Input order",
    })
  })

  it("keeps blanks last when sorting numbers in either direction", () => {
    const text = "name,score\nAda,10\nGrace,\nAlan,2"
    expect(
      computeWith(definition, {
        text,
        operation: "sort",
        sortColumn: "score",
        sortDirection: "desc",
        sortNumeric: true,
      }).primaryText,
    ).toBe(["name,score", "Ada,10", "Alan,2", "Grace,"].join("\n"))
  })

  it("rejects unknown sort and filter columns", () => {
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.sort,
        operation: "sort",
        sortColumn: "rank",
      }).blocks[0],
    ).toMatchObject({ kind: "notice", tone: "error", title: "The column “rank” was not found." })
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.sort,
        operation: "sort",
        filterColumn: "rank",
      }).blocks[0],
    ).toMatchObject({ kind: "notice", tone: "error", title: "The column “rank” was not found." })
  })
})

describe("csv-studio split", () => {
  it("splits the widest cell into numbered columns", () => {
    const result = computeWith(definition, {
      text: CSV_STUDIO_SAMPLES.split,
      operation: "split",
      splitColumn: "tags",
      splitOn: "|",
    })
    expect(result.primaryText).toBe(SPLIT)
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Input rows", value: "3" },
      { label: "Split column", value: "tags" },
      { label: "Parts", value: "3" },
      { label: "Output columns", value: "5" },
    ])
  })

  it("keeps quoted commas and Unicode intact", () => {
    const result = computeWith(definition, {
      text: 'name,tags\n"Zoë, Jr.",a|b\n李雷,甲|乙|丙',
      operation: "split",
      splitColumn: "tags",
      splitOn: "|",
    })
    expect(result.primaryText).toBe(
      ["name,tags 1,tags 2,tags 3", '"Zoë, Jr.",a,b,', "李雷,甲,乙,丙"].join("\n"),
    )
  })

  it("rejects an empty separator and an unknown column", () => {
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.split,
        operation: "split",
        splitColumn: "tags",
        splitOn: "",
      }).blocks[0],
    ).toMatchObject({ kind: "notice", tone: "error", title: "Enter the text to split on." })
    expect(
      computeWith(definition, {
        text: CSV_STUDIO_SAMPLES.split,
        operation: "split",
        splitColumn: "labels",
      }).blocks[0],
    ).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "The column “labels” was not found.",
    })
  })
})

describe("csv-studio selector", () => {
  it("runs every operation through the general studio selector", () => {
    const cases: ReadonlyArray<readonly [CsvValues["operation"], string, Partial<CsvValues>]> = [
      ["analyze", CSV_STUDIO_SAMPLES.analyze, {}],
      ["chart", CSV_STUDIO_SAMPLES.chart, { chartColumn: "revenue", chartLabel: "month" }],
      ["dedupe", CSV_STUDIO_SAMPLES.dedupe, {}],
      ["merge", CSV_STUDIO_SAMPLES.merge, { mergeColumns: "first,last" }],
      ["missing", CSV_STUDIO_SAMPLES.missing, {}],
      ["sort", CSV_STUDIO_SAMPLES.sort, { sortColumn: "score", sortNumeric: true }],
      ["split", CSV_STUDIO_SAMPLES.split, { splitColumn: "tags", splitOn: "|" }],
    ]
    for (const [operation, text, values] of cases) {
      const result = computeWith(definition, { text, operation, ...values })
      expect(result.primaryText?.length ?? 0).toBeGreaterThan(0)
      expect(result.blocks.some((block) => block.kind === "notice" && block.tone === "error")).toBe(
        false,
      )
      expect(result.blocks.length).toBeGreaterThanOrEqual(3)
    }
  })

  it("is deterministic for repeated studio runs", () => {
    const first = computeWith(definition, { operation: "analyze" })
    const second = computeWith(definition, { operation: "analyze" })
    expect(JSON.stringify(first)).toBe(JSON.stringify(second))
  })
})
