import { describe, expect, it } from "vitest"
import type { CodeBlock, NoticeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { buildInClause, buildInsert, detectDelimiter, quoteIdentifier, sqlString } from "./sql.ts"

const codeOf = (result: { readonly blocks: ReadonlyArray<{ readonly kind: string }> }): string => {
  const block = result.blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not code")
  return (block as CodeBlock).code
}

const noticeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): NoticeBlock | undefined =>
  blocks.find((block): block is NoticeBlock => block.kind === "notice")

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

describe("sql-tools", () => {
  it("declares the four inventory presets with exact categories and cross-listings", () => {
    expect(
      meta.presets.map((preset) => [preset.slug, preset.name, preset.category, preset.alsoIn]),
    ).toEqual([
      ["csv-to-sql", "CSV to SQL INSERT", "data", []],
      ["json-to-sql", "JSON to SQL INSERT", "data", []],
      ["sql-in-clause", "SQL IN Clause Generator", "developer", []],
      ["sql-insert-generator", "SQL INSERT Generator", "developer", []],
    ])
    expect(meta.presets.find((preset) => preset.slug === "csv-to-sql")?.locked).toEqual({
      mode: "insert",
      source: "csv",
    })
    expect(meta.presets.find((preset) => preset.slug === "json-to-sql")?.locked).toEqual({
      mode: "insert",
      source: "json",
    })
    expect(meta.presets.find((preset) => preset.slug === "sql-in-clause")?.locked).toEqual({
      mode: "in",
    })
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.output).toBe("sql")
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    expect(codeOf(results[0] ?? { blocks: [] })).toContain('INSERT INTO "people"')
    expect(codeOf(results[1] ?? { blocks: [] })).toContain("TRUE")
    expect(codeOf(results[2] ?? { blocks: [] })).toBe("IN ('Ada Lovelace', 'Grace Hopper', 42)")
    expect(statsOf(results[3]?.blocks ?? []).items[0]).toEqual({ label: "Rows", value: "3" })
  })

  it("writes CSV rows with the header as columns and escapes quotes", () => {
    const result = computeWith(definition, {
      text: "name,note\nO'Reilly,it's fine\nAda,ok",
      source: "csv",
      table: "people",
    })
    expect(codeOf(result).split("\n")).toEqual([
      `INSERT INTO "people" ("name", "note") VALUES ('O''Reilly', 'it''s fine');`,
      `INSERT INTO "people" ("name", "note") VALUES ('Ada', 'ok');`,
    ])
    expect(result.primaryText).toBe(codeOf(result))
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Rows", value: "2" },
      { label: "Columns", value: "2" },
      { label: "Source", value: "CSV rows" },
      { label: "Dialect", value: "Standard SQL" },
    ])
  })

  it("detects commas, semicolons, tabs and pipes, and supports headerless rows", () => {
    expect(detectDelimiter("a;b\n1;2")).toBe(";")
    expect(detectDelimiter("a\tb\n1\t2")).toBe("\t")
    expect(detectDelimiter("a|b\n1|2")).toBe("|")
    expect(detectDelimiter('"a,b";c')).toBe(";")

    const semicolon = computeWith(definition, {
      text: "name;score\nAda;98",
      source: "csv",
      table: "scores",
    })
    expect(codeOf(semicolon)).toBe(`INSERT INTO "scores" ("name", "score") VALUES ('Ada', '98');`)

    const headerless = computeWith(definition, {
      text: "Ada,98",
      source: "csv",
      header: false,
      table: "people",
    })
    expect(codeOf(headerless)).toBe(
      `INSERT INTO "people" ("column_1", "column_2") VALUES ('Ada', '98');`,
    )
  })

  it("honours explicit columns, empty-as-null and dialect quoting", () => {
    const custom = computeWith(definition, {
      text: "name,score\nAda,98",
      source: "csv",
      columns: "person, points",
      table: "public.scores",
    })
    expect(codeOf(custom)).toBe(
      `INSERT INTO "public"."scores" ("person", "points") VALUES ('Ada', '98');`,
    )

    const nulls = computeWith(definition, {
      text: "name,note\nAda,\nGrace,hi",
      source: "csv",
      table: "people",
    })
    expect(codeOf(nulls)).toContain("VALUES ('Ada', NULL);")
    expect(codeOf(nulls)).toContain("VALUES ('Grace', 'hi');")

    const mysql = computeWith(definition, {
      text: "name,note\nAda,C:\\Temp",
      source: "csv",
      table: "people",
      dialect: "mysql",
    })
    expect(codeOf(mysql)).toBe(
      "INSERT INTO `people` (`name`, `note`) VALUES ('Ada', 'C:\\\\Temp');",
    )
    expect(sqlString("O'Reilly", "standard")).toBe("'O''Reilly'")
    expect(quoteIdentifier("app.people", "mysql")).toBe("`app`.`people`")
  })

  it("keeps JSON number, boolean, null and nested values typed", () => {
    const result = computeWith(definition, {
      source: "json",
      table: "people",
      text: JSON.stringify([
        { name: "Ada", score: 98, active: true, tags: ["x"], missing: null },
        { name: "Grace", score: 95.5, active: false, extra: "yes" },
      ]),
    })
    expect(codeOf(result).split("\n")).toEqual([
      `INSERT INTO "people" ("name", "score", "active", "tags", "missing", "extra") VALUES ('Ada', 98, TRUE, '["x"]', NULL, NULL);`,
      `INSERT INTO "people" ("name", "score", "active", "tags", "missing", "extra") VALUES ('Grace', 95.5, FALSE, NULL, NULL, 'yes');`,
    ])

    const sqlite = computeWith(definition, {
      source: "json",
      table: "people",
      dialect: "sqlite",
      text: JSON.stringify([{ active: true }]),
    })
    expect(codeOf(sqlite)).toBe(`INSERT INTO "people" ("active") VALUES (1);`)
  })

  it("reports ragged rows, empty input and non-object JSON as notices", () => {
    const ragged = computeWith(definition, { text: "name,score\nAda", source: "csv" })
    expect(noticeOf(ragged.blocks)?.tone).toBe("error")
    expect(noticeOf(ragged.blocks)?.body).toContain("CSV row 2 has 1 column")

    const empty = computeWith(definition, { text: "   ", source: "csv" })
    expect(noticeOf(empty.blocks)?.title).toBe("Could not build the SQL")

    const notObjects = computeWith(definition, { text: "[1, 2]", source: "json" })
    expect(noticeOf(notObjects.blocks)?.body).toContain("JSON record 1 is not an object")

    const noTable = computeWith(definition, { text: "a\n1", source: "csv", table: "" })
    expect(noticeOf(noTable.blocks)?.body).toContain("Name the table")
  })

  it("builds IN lists in auto, string and number modes", () => {
    expect(
      buildInClause("a, b, 42, a", {
        inType: "auto",
        column: "",
        dedupe: true,
        dialect: "standard",
      }),
    ).toMatchObject({
      sql: "IN ('a', 'b', 42)",
      values: ["a", "b", "42"],
      numeric: 1,
      quoted: 2,
    })
    expect(
      buildInClause("1, 2", { inType: "strings", column: "", dedupe: false, dialect: "standard" })
        .sql,
    ).toBe("IN ('1', '2')")
    expect(
      buildInClause("1, 2.5", {
        inType: "numbers",
        column: "score",
        dedupe: false,
        dialect: "standard",
      }).sql,
    ).toBe(`"score" IN (1, 2.5)`)
    expect(() =>
      buildInClause("1, x", {
        inType: "numbers",
        column: "",
        dedupe: false,
        dialect: "standard",
      }),
    ).toThrow(/“x” is not a number/u)
    expect(
      buildInClause("a\nb\na", { inType: "auto", column: "", dedupe: false, dialect: "standard" })
        .sql,
    ).toBe("IN ('a', 'b', 'a')")
  })

  it("returns a notice for an empty IN list", () => {
    const result = computeWith(definition, { mode: "in", text: " , \n " })
    expect(noticeOf(result.blocks)?.tone).toBe("error")
    expect(noticeOf(result.blocks)?.body).toContain("No values were found")
  })

  it("keeps one INSERT per row and rejects unsupported shapes", () => {
    const output = buildInsert("a\n1\n2", {
      source: "csv",
      table: "t",
      columns: "",
      header: true,
      emptyAsNull: true,
      dialect: "standard",
    })
    expect(output.rowCount).toBe(2)
    expect(output.sql.split("\n")).toHaveLength(2)

    expect(() =>
      buildInsert("[]", {
        source: "json",
        table: "t",
        columns: "",
        header: true,
        emptyAsNull: true,
        dialect: "standard",
      }),
    ).toThrow(/array is empty/u)
  })
})
