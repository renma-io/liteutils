import { describe, expect, it } from "vitest"
import type { CodeBlock, StatsBlock } from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition, { minifySql } from "./index.ts"
import { meta } from "./meta.ts"

const codeOf = (blocks: ReadonlyArray<{ readonly kind: string }>): CodeBlock => {
  const block = blocks[0]
  if (block?.kind !== "code") throw new Error("the first block is not a code block")
  return block as CodeBlock
}

const statsOf = (blocks: ReadonlyArray<{ readonly kind: string }>): StatsBlock => {
  const block = blocks.find((candidate) => candidate.kind === "stats")
  if (block?.kind !== "stats") throw new Error("the result has no stats block")
  return block as StatsBlock
}

const FORMATTED = [
  "SELECT",
  "  u.id,",
  "  u.name,",
  "  count(o.id) AS orders",
  "FROM",
  "  users u",
  "  LEFT JOIN orders o",
  "    ON o.user_id = u.id",
  "WHERE",
  "  u.active = TRUE",
  "  AND u.created_at >= '2024-01-01'",
  "GROUP BY",
  "  u.id,",
  "  u.name",
  "ORDER BY",
  "  orders DESC",
  "LIMIT 10;",
].join("\n")

describe("sql-formatter", () => {
  it("every preset produces an answer from its defaults", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(2)
    const result = results[0]
    if (result === undefined) throw new Error("the preset produced no result")

    expect(result.primaryText).toBe(FORMATTED)
    expect(codeOf(result.blocks)).toMatchObject({
      language: "sql",
      code: FORMATTED,
      fileName: "query.sql",
    })
    expect(statsOf(result.blocks).items).toEqual([
      { label: "Lines", value: "17" },
      { label: "Characters", value: String(FORMATTED.length) },
    ])
  })

  it("ships the SQL Minifier preset with one-line output", () => {
    const preset = meta.presets.find((candidate) => candidate.slug === "sql-minifier")
    expect(preset).toMatchObject({
      name: "SQL Minifier",
      category: "developer",
      locked: { mode: "minify" },
    })
    expect(preset?.description.length).toBeGreaterThanOrEqual(20)
    expect(preset?.description.length).toBeLessThanOrEqual(120)
    expect(preset?.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset?.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset?.copy.howTo).toHaveLength(3)

    const results = runPresetDefaults(definition)
    const minified = results[1]
    if (minified === undefined) throw new Error("the minifier preset produced no result")
    expect(minified.primaryText).not.toContain("\n")
    expect(minified.primaryText).toContain("select u.id, u.name")
    expect(codeOf(minified.blocks)).toMatchObject({ language: "sql", fileName: "query.min.sql" })
  })

  it("minifies a known query and drops or keeps comments", () => {
    const source = "SELECT  a,\n  b\nFROM t -- note\nWHERE a=1"
    expect(minifySql(source)).toBe("SELECT a, b FROM t WHERE a = 1")
    expect(minifySql(source, true)).toBe("SELECT a, b FROM t -- note\nWHERE a = 1")
    expect(minifySql("select /*+ index(t) */ a from t", true)).toBe(
      "select /*+ index(t) */ a from t",
    )
    const kept = computeWith(definition, { mode: "minify", text: source, keepComments: true })
    expect(kept.primaryText).toBe("SELECT a, b FROM t -- note\nWHERE a = 1")
    expect(statsOf(kept.blocks).items.at(-1)).toEqual({
      label: "Comments",
      value: "1 kept",
    })
  })

  it("returns a minifier notice for empty input", () => {
    const result = computeWith(definition, { mode: "minify", text: "  \n " })
    expect(result.blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste a SQL statement first.",
    })
  })

  it("indents a subquery and keeps keywords uppercase", () => {
    const result = computeWith(definition, {
      text: "select id, name from users where id in (select user_id from orders where total > 100) order by name;",
    })
    expect(result.primaryText).toBe(
      [
        "SELECT",
        "  id,",
        "  name",
        "FROM",
        "  users",
        "WHERE",
        "  id IN (",
        "  SELECT",
        "    user_id",
        "  FROM",
        "    orders",
        "  WHERE",
        "    total > 100",
        "  )",
        "ORDER BY",
        "  name;",
      ].join("\n"),
    )
  })

  it("keeps string literals, quoted identifiers and comments as written", () => {
    const result = computeWith(definition, {
      text: "-- pick active users\nselect id, 'A B' as label from users -- trailing\nwhere active = true;",
    })
    expect(result.primaryText).toBe(
      [
        "-- pick active users",
        "SELECT",
        "  id,",
        "  'A B' AS label",
        "FROM",
        "  users",
        "  -- trailing",
        "WHERE",
        "  active = TRUE;",
      ].join("\n"),
    )
  })

  it("returns a notice for empty input", () => {
    for (const text of ["", "   \n\t "]) {
      const result = computeWith(definition, { text })
      expect(result.blocks[0]).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Paste a SQL statement first.",
      })
      expect(result.primaryText).toBeUndefined()
    }
  })

  it("has a legacyOptions function even though the old page had no options", () => {
    const legacyOptions = meta.legacyOptions
    if (legacyOptions === undefined) throw new Error("sql-formatter has no legacyOptions")
    expect(legacyOptions({}, "sql-formatter")).toEqual({})
    expect(legacyOptions({ ignored: "value" }, "sql-formatter")).toEqual({})
  })

  it("ships the contract preset with complete copy and a chainable SQL output", () => {
    expect(definition.meta).toBe(meta)
    const preset = meta.presets[0]
    expect(preset).toMatchObject({
      slug: "sql-formatter",
      name: "SQL Formatter",
      category: "developer",
    })
    expect(preset.description.length).toBeGreaterThanOrEqual(20)
    expect(preset.description.length).toBeLessThanOrEqual(120)
    expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
    expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
    expect(preset.copy.howTo).toHaveLength(3)
    expect(meta.output).toBe("sql")
    expect(meta.fields.text).toMatchObject({ type: "text", primary: true })
  })
})
