import { describe, expect, it } from "vitest"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { meta } from "./meta.ts"
import { inferSchema, jsonStats, treeRows } from "./schema.ts"

const textOf = (result: ReturnType<typeof computeWith>): string => result.primaryText ?? ""
const noticeOf = (result: ReturnType<typeof computeWith>) => {
  const block = result.blocks.find((candidate) => candidate.kind === "notice")
  return block?.kind === "notice" ? block : undefined
}

describe("json-studio", () => {
  it("declares the exact inventory presets, cross-listings and locks", () => {
    expect(meta.presets.map((preset) => [preset.slug, preset.name, preset.category])).toEqual([
      ["json-schema", "JSON Schema Generator", "data"],
      ["json-studio", "JSON Studio", "data"],
      ["json-validator", "JSON Validator", "data"],
      ["json-viewer", "JSON Viewer", "data"],
    ])
    expect(meta.presets.every((preset) => preset.alsoIn?.join(",") === "developer")).toBe(true)
    expect(meta.presets.map((preset) => preset.locked)).toEqual([
      { view: "schema" },
      { view: "studio" },
      { view: "validate" },
      { view: "tree" },
    ])
    for (const preset of meta.presets) {
      expect(preset.keywords.length).toBeGreaterThanOrEqual(3)
      expect(preset.copy.faq.length).toBeGreaterThanOrEqual(1)
      expect(preset.copy.howTo?.length ?? 0).toBeGreaterThanOrEqual(2)
      expect(preset.description.length).toBeGreaterThanOrEqual(20)
      expect(preset.description.length).toBeLessThanOrEqual(120)
    }
    expect(meta.output).toBe("json")
    expect(meta.accepts).toEqual(["json", "text"])
  })

  it("runs every preset default without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(4)
    expect(textOf(results[0] ?? { blocks: [] })).toContain('"$schema"')
    expect(textOf(results[1] ?? { blocks: [] })).toContain('"name": "Liteutils"')
    expect(noticeOf(results[2] ?? { blocks: [] })?.title).toBe("Valid JSON")
    expect(textOf(results[3] ?? { blocks: [] })).toContain('"tools": 300')
  })

  it("formats and optionally sorts object keys without reordering arrays", () => {
    const result = computeWith(definition, {
      text: '{"b":[3,1],"a":{"z":true,"c":null}}',
      view: "studio",
      sortKeys: true,
    })
    expect(textOf(result)).toBe(
      '{\n  "a": {\n    "c": null,\n    "z": true\n  },\n  "b": [\n    3,\n    1\n  ]\n}',
    )
    const four = computeWith(definition, { text: '{"a":1}', view: "studio", indent: "4" })
    expect(textOf(four)).toBe('{\n    "a": 1\n}')
    const tab = computeWith(definition, { text: '{"a":1}', view: "studio", indent: "tab" })
    expect(textOf(tab)).toBe('{\n\t"a": 1\n}')
  })

  it("infers an object, array and mixed JSON Schema", () => {
    const schema = inferSchema(
      { name: "Ada", age: 36, active: true, tags: ["x"] },
      { title: "Person" },
    )
    expect(schema).toEqual({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      title: "Person",
      type: "object",
      properties: {
        name: { type: "string" },
        age: { type: "integer" },
        active: { type: "boolean" },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["name", "age", "active", "tags"],
    })
    expect(inferSchema([1, "a", true])).toMatchObject({
      type: "array",
      items: {
        anyOf: [{ type: "integer" }, { type: "string" }, { type: "boolean" }],
      },
    })
    expect(inferSchema([{ a: 1 }, { a: 2, b: "x" }], { markRequired: false })).toMatchObject({
      type: "array",
      items: {
        type: "object",
        properties: { a: { type: "integer" }, b: { type: "string" } },
      },
    })
    expect(inferSchema({ maybe: 1 }, { markRequired: false })).not.toHaveProperty("required")
    expect(inferSchema([], { title: "" })).toMatchObject({ type: "array" })
    expect(inferSchema([], { title: "" })).not.toHaveProperty("title")
    expect(inferSchema(null)).toMatchObject({ type: "null" })
    expect(inferSchema(1.5)).toMatchObject({ type: "number" })
  })

  it("builds a tree with paths, types and previews", () => {
    const rows = treeRows({ name: "Ada", tags: ["a", "b"], meta: { ok: true } }, 10)
    expect(rows).toEqual([
      { path: "$", type: "object", value: "{3 keys}" },
      { path: "$.name", type: "string", value: '"Ada"' },
      { path: "$.tags", type: "array", value: "[2 items]" },
      { path: "$.tags[0]", type: "string", value: '"a"' },
      { path: "$.tags[1]", type: "string", value: '"b"' },
      { path: "$.meta", type: "object", value: "{1 key}" },
      { path: "$.meta.ok", type: "boolean", value: "true" },
    ])
    expect(treeRows({ a: 1 }, 1)).toHaveLength(1)
    expect(jsonStats({ a: [1, 2] })).toEqual({
      type: "object",
      depth: 3,
      nodes: 4,
      objects: 1,
      arrays: 1,
      leaves: 2,
    })
  })

  it("reports invalid JSON with a line and keeps the result a notice", () => {
    const result = computeWith(definition, { text: '{"a":1,}', view: "validate" })
    expect(noticeOf(result)?.tone).toBe("error")
    expect(textOf(result)).toContain("Invalid JSON")
    expect(textOf(result)).toContain("line")
    const empty = computeWith(definition, { text: "   ", view: "studio" })
    expect(noticeOf(empty)?.title).toBe("Invalid JSON")
  })

  it("caps the tree path table without losing the parsed document", () => {
    const value = Object.fromEntries(
      Array.from({ length: 400 }, (_, index) => [`key${index}`, index]),
    )
    const rows = treeRows(value, 300)
    expect(rows).toHaveLength(300)
    const result = computeWith(definition, {
      text: JSON.stringify(value),
      view: "tree",
    })
    expect(result.blocks[0]?.kind).toBe("json")
    expect(noticeOf(result)?.title).toBe("The path table is capped.")
    expect(textOf(result)).toContain('"key399"')
  })
})
