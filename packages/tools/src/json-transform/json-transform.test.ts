import { describe, expect, it } from "vitest"
import type {
  CodeBlock,
  NoticeBlock,
  Preset,
  Result,
  StatsBlock,
  ValuesOf,
} from "@liteutils/toolkit"
import { computeWith, runPresetDefaults } from "@liteutils/toolkit/testing"
import definition from "./index.ts"
import { JSON_TRANSFORM_SAMPLES, EXPECTED_PRESET_SLUGS, meta } from "./meta.ts"

type JsonValues = ValuesOf<typeof meta.fields>

const presets = meta.presets as ReadonlyArray<Preset<JsonValues>>

const blockOf = <B extends Result["blocks"][number]>(
  blocks: Result["blocks"],
  kind: B["kind"],
): B => {
  const block = blocks.find((candidate) => candidate.kind === kind)
  if (block === undefined) throw new Error(`the result has no ${kind} block`)
  return block as B
}

const noticeOf = (result: Result): NoticeBlock => blockOf<NoticeBlock>(result.blocks, "notice")

const preset = (slug: string): Preset<JsonValues> => {
  const found = presets.find((candidate) => candidate.slug === slug)
  if (found === undefined) throw new Error(`missing preset ${slug}`)
  return found
}

const NESTED = {
  user: {
    name: "Ada Lovelace",
    roles: ["admin", "editor"],
    "address.book": { city: "London", country: "UK" },
    preferences: {},
  },
  active: true,
}

const FLAT = {
  "user.name": "Ada Lovelace",
  "user.roles[0]": "admin",
  "user.roles[1]": "editor",
  'user["address.book"].city': "London",
  'user["address.book"].country': "UK",
  "user.preferences": {},
  active: true,
}

const names = [
  "JSON Escape",
  "JSON Flatten",
  "JSON Minifier",
  "JSONPath Tester",
  "JSON Sort Keys",
  "JSON to TypeScript",
  "JSON Unescape",
  "JSON Unflatten",
]

describe("json-transform contracts", () => {
  it("ships exactly the eight inventory presets with original copy", () => {
    expect(meta).toMatchObject({
      id: "json-transform",
      kind: "compute",
      layout: "split-text",
      icon: "code",
      output: "json",
      accepts: ["json", "text"],
    })
    expect(presets.map((item) => item.slug)).toEqual(EXPECTED_PRESET_SLUGS)
    expect(presets.map((item) => item.name)).toEqual(names)

    for (const item of presets) {
      expect(item.category).toBe("data")
      expect(item.alsoIn).toEqual(["developer"])
      expect(item.description.length).toBeGreaterThanOrEqual(20)
      expect(item.description.length).toBeLessThanOrEqual(120)
      expect(item.keywords.length).toBeGreaterThanOrEqual(3)
      expect(item.copy.faq.length).toBeGreaterThanOrEqual(2)
      expect(item.copy.howTo).toHaveLength(3)
      expect(item.copy.example?.length ?? 0).toBeGreaterThan(10)
    }
  })

  it("keeps the eight operation locks exact", () => {
    const locks: Readonly<Record<string, string>> = {
      "json-escape": "escape",
      "json-flatten": "flatten",
      "json-minifier": "minify",
      "json-path": "path",
      "json-sort-keys": "sort",
      "json-to-typescript": "typescript",
      "json-unescape": "unescape",
      "json-unflatten": "unflatten",
    }
    for (const item of presets) {
      expect(item.locked).toEqual({ operation: locks[item.slug] })
    }
    expect(meta.fields.operation.options.map((option) => option.value)).toEqual([
      "escape",
      "flatten",
      "minify",
      "path",
      "sort",
      "typescript",
      "unescape",
      "unflatten",
    ])
  })

  it("pins field defaults and every preset starting value", () => {
    const defaults = Object.fromEntries(
      Object.entries(meta.fields).map(([key, field]) => [key, field.default]),
    )
    expect(defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.flatten,
      operation: "flatten",
      indent: "2",
      path: "$.team[1].skills[0]",
      typeName: "Root",
      escapeQuoted: true,
    })

    expect(preset("json-escape").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.escape,
      operation: "escape",
    })
    expect(preset("json-flatten").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.flatten,
      operation: "flatten",
    })
    expect(preset("json-minifier").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.minify,
      operation: "minify",
    })
    expect(preset("json-path").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.path,
      operation: "path",
    })
    expect(preset("json-sort-keys").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.sort,
      operation: "sort",
    })
    expect(preset("json-to-typescript").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.typescript,
      operation: "typescript",
    })
    expect(preset("json-unescape").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.unescape,
      operation: "unescape",
    })
    expect(preset("json-unflatten").defaults).toEqual({
      text: JSON_TRANSFORM_SAMPLES.unflatten,
      operation: "unflatten",
    })
  })

  it("shows operation options only on their own operation", () => {
    expect(meta.fields.indent.visibleWhen).toEqual({
      field: "operation",
      is: ["flatten", "path", "sort", "unflatten"],
    })
    expect(meta.fields.path.visibleWhen).toEqual({ field: "operation", is: ["path"] })
    expect(meta.fields.typeName.visibleWhen).toEqual({
      field: "operation",
      is: ["typescript"],
    })
    expect(meta.fields.escapeQuoted.visibleWhen).toEqual({
      field: "operation",
      is: ["escape"],
    })
  })

  it("runs every preset from its defaults without an error notice", () => {
    const results = runPresetDefaults(definition)
    expect(results).toHaveLength(8)
    const bySlug = new Map(presets.map((item, index) => [item.slug, results[index]]))

    expect(bySlug.get("json-escape")?.primaryText).toBe(JSON_TRANSFORM_SAMPLES.unescape)
    expect(JSON.parse(bySlug.get("json-flatten")?.primaryText ?? "")).toEqual(FLAT)
    expect(bySlug.get("json-minifier")?.primaryText).toBe(
      JSON.stringify(JSON.parse(JSON_TRANSFORM_SAMPLES.minify)),
    )
    expect(bySlug.get("json-path")?.primaryText).toBe('"compilers"')
    expect(bySlug.get("json-sort-keys")?.primaryText).toBe(
      JSON.stringify(
        {
          alpha: { bravo: [3, 2, 1], zulu: true },
          middle: "value",
          zebra: 1,
        },
        null,
        2,
      ),
    )
    expect(bySlug.get("json-to-typescript")?.primaryText).toContain("export type Root = Array<{")
    expect(bySlug.get("json-unescape")?.primaryText).toBe(JSON_TRANSFORM_SAMPLES.escape)
    expect(JSON.parse(bySlug.get("json-unflatten")?.primaryText ?? "")).toEqual(NESTED)
  })

  it("is deterministic across repeated runs", () => {
    const first = runPresetDefaults(definition)
    const second = runPresetDefaults(definition)
    expect(second.map((result) => result.primaryText)).toEqual(
      first.map((result) => result.primaryText),
    )
  })
})

describe("json-transform escape and unescape", () => {
  it("escapes quoted and unquoted strings", () => {
    const quoted = computeWith(definition, {
      text: 'a "b"\nline',
      operation: "escape",
      escapeQuoted: true,
    })
    expect(quoted.primaryText).toBe('"a \\"b\\"\\nline"')
    expect(blockOf<CodeBlock>(quoted.blocks, "code")).toMatchObject({
      language: "json",
      fileName: "escaped-string.json",
    })

    const bare = computeWith(definition, {
      text: 'a "b"\nline',
      operation: "escape",
      escapeQuoted: false,
    })
    expect(bare.primaryText).toBe('a \\"b\\"\\nline')
    expect(blockOf<CodeBlock>(bare.blocks, "code")).toMatchObject({
      language: "text",
      fileName: "escaped-string.txt",
    })
  })

  it("unescapes quoted and bare escapes, including Unicode", () => {
    expect(
      computeWith(definition, {
        text: '"line one\\nline two\\uD83D\\uDE00"',
        operation: "unescape",
      }).primaryText,
    ).toBe("line one\nline two😀")
    expect(
      computeWith(definition, {
        text: "line one\\nline two",
        operation: "unescape",
      }).primaryText,
    ).toBe("line one\nline two")
  })

  it("reports empty input and invalid escapes as notices", () => {
    expect(computeWith(definition, { text: "", operation: "escape" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste text to escape.",
    })
    expect(computeWith(definition, { text: "", operation: "unescape" }).blocks[0]).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Paste escaped text first.",
    })

    const invalid = computeWith(definition, {
      text: "bad\\x",
      operation: "unescape",
    })
    expect(noticeOf(invalid)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "That string could not be unescaped.",
    })
    expect(noticeOf(invalid).body).toContain("Unknown escape")
  })
})

describe("json-transform minify and sort", () => {
  it("minifies JSON and reports the saved characters", () => {
    const result = computeWith(definition, {
      text: '{ "a": 1, "b": [true, null] }',
      operation: "minify",
    })
    expect(result.primaryText).toBe('{"a":1,"b":[true,null]}')
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Input characters", value: "29" },
      { label: "Output characters", value: "23" },
      { label: "Saved", value: "6 characters (21%)" },
    ])
  })

  it("sorts object keys recursively and leaves arrays in place", () => {
    const result = computeWith(definition, {
      text: '{"z":1,"a":{"d":4,"b":2},"list":[{"y":1,"x":2},3]}',
      operation: "sort",
    })
    expect(JSON.parse(result.primaryText ?? "")).toEqual({
      a: { b: 2, d: 4 },
      list: [{ x: 2, y: 1 }, 3],
      z: 1,
    })
    expect(result.primaryText).toBe(
      [
        "{",
        '  "a": {',
        '    "b": 2,',
        '    "d": 4',
        "  },",
        '  "list": [',
        "    {",
        '      "x": 2,',
        '      "y": 1',
        "    },",
        "    3",
        "  ],",
        '  "z": 1',
        "}",
      ].join("\n"),
    )
  })

  it("rejects invalid or empty JSON for every parsing operation", () => {
    const operations = ["flatten", "minify", "path", "sort", "typescript", "unflatten"] as const
    for (const operation of operations) {
      expect(computeWith(definition, { text: " ", operation }).blocks[0], operation).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "Paste JSON first.",
      })
      expect(
        computeWith(definition, { text: "{bad", operation }).blocks[0],
        operation,
      ).toMatchObject({
        kind: "notice",
        tone: "error",
        title: "That JSON could not be read.",
      })
    }
  })
})

describe("json-transform flatten and unflatten", () => {
  it("flattens nested values, arrays, special keys and empty containers", () => {
    const result = computeWith(definition, {
      text: JSON.stringify(NESTED),
      operation: "flatten",
    })
    expect(JSON.parse(result.primaryText ?? "")).toEqual(FLAT)
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Flat paths", value: "7" },
      { label: "Max depth", value: "3" },
    ])
  })

  it("round-trips flatten and unflatten inside the compute host", () => {
    const flat =
      computeWith(definition, {
        text: JSON.stringify(NESTED),
        operation: "flatten",
      }).primaryText ?? ""
    const rebuilt = computeWith(definition, { text: flat, operation: "unflatten" })
    expect(JSON.parse(rebuilt.primaryText ?? "")).toEqual(NESTED)
  })

  it("reports conflicting paths and malformed path syntax", () => {
    const conflict = computeWith(definition, {
      text: '{"a":1,"a.b":2}',
      operation: "unflatten",
    })
    expect(noticeOf(conflict)).toMatchObject({
      kind: "notice",
      tone: "error",
      title: "Those paths could not be unflattened.",
    })
    expect(noticeOf(conflict).body).toContain("nested value")

    const malformed = computeWith(definition, {
      text: '{"a..b":1}',
      operation: "unflatten",
    })
    expect(noticeOf(malformed).body).toContain("empty key between dots")

    const array = computeWith(definition, {
      text: "[1,2,3]",
      operation: "unflatten",
    })
    expect(noticeOf(array).body).toContain("empty array")
  })
})

describe("json-transform TypeScript", () => {
  it("infers interfaces and warns when it repairs a type name", () => {
    const result = computeWith(definition, {
      text: '{"id":1,"items":[{"name":"Ada"},{"name":"Grace","team":"Compiler"}]}',
      operation: "typescript",
      typeName: "my type",
    })
    expect(result.primaryText).toContain("export interface MyType {")
    expect(result.primaryText).toContain("team?: string")
    expect(blockOf<CodeBlock>(result.blocks, "code")).toMatchObject({
      language: "ts",
      fileName: "types.ts",
    })
    expect(blockOf<NoticeBlock>(result.blocks, "notice")).toMatchObject({
      tone: "warn",
      title: "Type name adjusted.",
    })
  })

  it("falls back to Root for a blank type name", () => {
    const result = computeWith(definition, {
      text: '{"a":1}',
      operation: "typescript",
      typeName: "   ",
    })
    expect(result.primaryText).toBe("export interface Root {\n  a: number\n}")
    expect(blockOf<StatsBlock>(result.blocks, "stats").items[0]).toEqual({
      label: "Root",
      value: "Root",
    })
    expect(noticeOf(result).body).toContain("blank type name")
  })

  it("does not add a warning for a valid name", () => {
    const result = computeWith(definition, {
      text: '{"a":1}',
      operation: "typescript",
      typeName: "Payload",
    })
    expect(result.blocks.some((block) => block.kind === "notice")).toBe(false)
  })
})

describe("json-transform JSONPath", () => {
  it("resolves dot names, quoted keys and indexes", () => {
    const result = computeWith(definition, {
      text: JSON.stringify({ "a.b": [{ name: "Ada" }], "": true }),
      operation: "path",
      path: '$["a.b"][0].name',
    })
    expect(result.primaryText).toBe('"Ada"')
    expect(blockOf<StatsBlock>(result.blocks, "stats").items).toEqual([
      { label: "Query", value: '$["a.b"][0].name' },
      { label: "Type", value: "string" },
      { label: "Segments", value: "3" },
    ])

    expect(
      computeWith(definition, {
        text: '{"a.b":[{"name":"Ada"}],"":true}',
        operation: "path",
        path: '$[""]',
      }).primaryText,
    ).toBe("true")
  })

  it("returns the whole document for the root query", () => {
    const result = computeWith(definition, {
      text: '{"a":1}',
      operation: "path",
      path: "$",
    })
    expect(JSON.parse(result.primaryText ?? "")).toEqual({ a: 1 })
  })

  it("warns on a valid query with no match", () => {
    const result = computeWith(definition, {
      text: JSON_TRANSFORM_SAMPLES.path,
      operation: "path",
      path: "$.team[9].name",
    })
    expect(noticeOf(result)).toMatchObject({
      tone: "warn",
      title: "No value matched that JSONPath.",
    })
    expect(noticeOf(result).body).toContain("The query is valid")
    expect(noticeOf(result).body).toContain("Supported syntax")
  })

  it("rejects unsupported or malformed paths with the documented subset", () => {
    const queries = ["$.team[*]", "$..name", "$.team[?(@.name)]", "$.team[-1]", "team", ""]
    for (const query of queries) {
      const result = computeWith(definition, {
        text: JSON_TRANSFORM_SAMPLES.path,
        operation: "path",
        path: query,
      })
      expect(noticeOf(result).tone, query).toBe("error")
      if (query.length === 0) {
        expect(noticeOf(result).title).toBe("Enter a JSONPath query.")
      } else {
        expect(noticeOf(result).title).toBe("That JSONPath could not be read.")
        expect(noticeOf(result).body, query).toContain("Supported syntax")
      }
    }
  })

  it("never reads inherited properties", () => {
    const result = computeWith(definition, {
      text: "{}",
      operation: "path",
      path: "$.constructor",
    })
    expect(noticeOf(result)).toMatchObject({
      tone: "warn",
      title: "No value matched that JSONPath.",
    })
  })
})
