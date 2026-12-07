import { describe, expect, it } from "vitest"
import {
  evaluateJsonPath,
  flattenJsonToPaths,
  parseFlatPath,
  parseJsonPath,
  PathError,
  unflattenJsonPaths,
} from "./paths.ts"

const flattened = (value: unknown): unknown => flattenJsonToPaths(value).value

describe("flattenJsonToPaths", () => {
  it("flattens objects and arrays into dot and bracket paths", () => {
    expect(
      flattened({
        user: { name: "Ada", roles: ["admin", "editor"] },
        active: true,
      }),
    ).toEqual({
      "user.name": "Ada",
      "user.roles[0]": "admin",
      "user.roles[1]": "editor",
      active: true,
    })
  })

  it("quotes keys that contain dots, brackets, quotes, spaces or leading digits", () => {
    expect(
      flattened({
        "a.b": 1,
        "a[0]": 2,
        'quote"key': 3,
        "": 4,
        "0": 5,
        café: 6,
        nested: { "x.y": 7 },
      }),
    ).toEqual({
      '["a.b"]': 1,
      '["a[0]"]': 2,
      '["quote\\"key"]': 3,
      '[""]': 4,
      '["0"]': 5,
      '["café"]': 6,
      'nested["x.y"]': 7,
    })
  })

  it("keeps a literal dotted key separate from a nested object with the same text", () => {
    expect(flattened({ "a.b": 1, a: { b: 2 } })).toEqual({
      '["a.b"]': 1,
      "a.b": 2,
    })
  })

  it("preserves empty objects, empty arrays and nested arrays", () => {
    const value = {
      user: { preferences: {}, tags: [], address: { city: "London" } },
      matrix: [[1, 2], []],
    }
    expect(flattened(value)).toEqual({
      "user.preferences": {},
      "user.tags": [],
      "user.address.city": "London",
      "matrix[0][0]": 1,
      "matrix[0][1]": 2,
      "matrix[1]": [],
    })
    expect(unflattenJsonPaths(flattened(value))).toEqual(value)
  })

  it("flattens a root array and leaves root scalars and empty roots alone", () => {
    expect(flattened([{ a: 1 }, [2, 3], [], {}])).toEqual({
      "[0].a": 1,
      "[1][0]": 2,
      "[1][1]": 3,
      "[2]": [],
      "[3]": {},
    })
    expect(flattened("value")).toBe("value")
    expect(flattened({})).toEqual({})
    expect(flattened([])).toEqual([])
  })

  it("reports path and depth counts without counting the root itself", () => {
    expect(flattenJsonToPaths({ a: { b: 1 }, c: [] })).toEqual({
      value: { "a.b": 1, c: [] },
      paths: 2,
      depth: 2,
    })
    expect(flattenJsonToPaths([])).toEqual({ value: [], paths: 0, depth: 0 })
  })

  it("round-trips every special key, empty container and root shape", () => {
    const values: ReadonlyArray<unknown> = [
      {},
      [],
      null,
      42,
      "text",
      true,
      { a: { b: [{ c: null }, {}, []] }, "d.e": "f" },
      [{ "a.b": 1 }, { "a.b": 2 }],
      { "": { "": [] } },
      {
        'a"b': "quote",
        "a\\b": "backslash",
        "line\nbreak": "newline",
        "a[0]": { "x.y": [] },
      },
    ]
    for (const value of values) {
      expect(unflattenJsonPaths(flattened(value))).toEqual(value)
    }
  })

  it("keeps __proto__ as data without touching the object prototype", () => {
    const source: unknown = JSON.parse('{"__proto__":{"polluted":true},"safe":1}')
    const flat = flattened(source)
    expect(flat).toEqual({ "__proto__.polluted": true, safe: 1 })
    const restored = unflattenJsonPaths(flat) as Record<string, unknown>
    expect(Object.hasOwn(restored, "__proto__")).toBe(true)
    expect(Object.getPrototypeOf(restored)).toBe(Object.prototype)
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined()
  })
})

describe("parseFlatPath", () => {
  it("reads dot keys, quoted keys and array indexes", () => {
    expect(parseFlatPath('a.b[0]["c.d"]')).toEqual([
      { kind: "key", key: "a" },
      { kind: "key", key: "b" },
      { kind: "index", index: 0 },
      { kind: "key", key: "c.d" },
    ])
    expect(parseFlatPath("['x y']")).toEqual([{ kind: "key", key: "x y" }])
    expect(parseFlatPath("[ 0 ]")).toEqual([{ kind: "index", index: 0 }])
    expect(parseFlatPath('[""]')).toEqual([{ kind: "key", key: "" }])
    expect(parseFlatPath("")).toEqual([{ kind: "key", key: "" }])
  })

  it("supports escaped dot keys", () => {
    expect(parseFlatPath("a\\.b.c")).toEqual([
      { kind: "key", key: "a.b" },
      { kind: "key", key: "c" },
    ])
  })

  it("rejects malformed flat paths with a clear error", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      [".a", /start with a dot/u],
      ["a.", /end with a dot/u],
      ["a..b", /empty key between dots/u],
      ["a.[0]", /not a bracket/u],
      ["a]", /Unexpected "\]"/u],
      ["[", /unclosed bracket/u],
      ["[]", /empty bracket/u],
      ["[-1]", /Negative array indexes/u],
      ["[01]", /leading zeros/u],
      ["[1.5]", /not supported/u],
      ["[*]", /Wildcards/u],
      ["[?(@.a)]", /Filter expressions/u],
      ["[0:2]", /Slices/u],
      ["[0,1]", /Unions/u],
      ["['unclosed]", /not closed/u],
      ["['bad\\x']", /Unknown escape/u],
      ["['bad\\u12']", /Invalid \\u escape/u],
      ["a[0]b", /Unexpected "b"/u],
      ["[1000001]", /too large/u],
    ]
    for (const [path, message] of cases) {
      expect(() => parseFlatPath(path), path).toThrow(PathError)
      expect(() => parseFlatPath(path), path).toThrow(message)
    }
  })
})

describe("unflattenJsonPaths", () => {
  it("rebuilds objects and arrays from dot and bracket paths", () => {
    expect(
      unflattenJsonPaths({
        "a.b": 1,
        "a.c[0]": 2,
        "a.c[1]": 3,
        "a.d[0].name": "Ada",
      }),
    ).toEqual({
      a: { b: 1, c: [2, 3], d: [{ name: "Ada" }] },
    })
  })

  it("accepts array indexes in any order and rejects gaps", () => {
    expect(unflattenJsonPaths({ "[1]": "b", "[0]": "a" })).toEqual(["a", "b"])
    expect(() => unflattenJsonPaths({ "a[1]": 1 })).toThrow(/index 0 is missing/u)
    expect(() => unflattenJsonPaths({ "a[0]": 1, "a[2]": 3 })).toThrow(/index 1 is missing/u)
  })

  it("keeps dot numbers as object keys and bracket numbers as indexes", () => {
    expect(unflattenJsonPaths({ "a.0": "zero" })).toEqual({ a: { 0: "zero" } })
    expect(unflattenJsonPaths({ "a[0]": "zero", "a[1]": "one" })).toEqual({
      a: ["zero", "one"],
    })
    expect(unflattenJsonPaths({ "a[0][0]": null, "a[0][1]": "x" })).toEqual({
      a: [[null, "x"]],
    })
  })

  it("preserves explicit empty containers and an empty key", () => {
    expect(unflattenJsonPaths({ "a.b": {}, "a.c": [], "": 1 })).toEqual({
      a: { b: {}, c: [] },
      "": 1,
    })
    expect(unflattenJsonPaths({})).toEqual({})
    expect(unflattenJsonPaths([])).toEqual([])
    expect(unflattenJsonPaths("text")).toBe("text")
    expect(unflattenJsonPaths(3)).toBe(3)
  })

  it("rejects conflicts instead of silently overwriting data", () => {
    const cases: ReadonlyArray<readonly [unknown, RegExp]> = [
      [{ a: 1, "a.b": 2 }, /nested value/u],
      [{ a: { b: 1 }, "a.c": 2 }, /nested value/u],
      [{ "a[0]": 1, "a.b": 2 }, /mixes an object and an array/u],
      [{ "[0]": 1, a: 2 }, /top-level/u],
      [{ "a.b": 1, 'a["b"]': 2 }, /already sets/u],
      [[1, 2], /empty array/u],
    ]
    for (const [value, message] of cases) {
      expect(() => unflattenJsonPaths(value)).toThrow(PathError)
      expect(() => unflattenJsonPaths(value)).toThrow(message)
    }
  })

  it("round-trips nested documents without invoking code", () => {
    const source = {
      team: [
        { name: "Ada", skills: ["math", "logic"] },
        { name: "Grace", skills: [] },
      ],
      meta: { "release.date": "2026-12-07", empty: {} },
    }
    expect(unflattenJsonPaths(flattened(source))).toEqual(source)
  })
})

describe("parseJsonPath and evaluateJsonPath", () => {
  const document: unknown = {
    team: [
      { name: "Ada", skills: ["math", "logic"] },
      { name: "Grace", skills: ["compilers"] },
    ],
    "a.b": { 0: "zero" },
    "": "empty key",
    active: true,
  }

  it("reads root, dot names, quoted keys and indexes", () => {
    const match = (query: string): unknown => {
      const result = evaluateJsonPath(document, parseJsonPath(query))
      expect(result.matched, query).toBe(true)
      return result.value
    }
    expect(match("$")).toEqual(document)
    expect(match("$.team[1].name")).toBe("Grace")
    expect(match("$['team'][0]['skills'][1]")).toBe("logic")
    expect(match('$["a.b"]["0"]')).toBe("zero")
    expect(match('$[""]')).toBe("empty key")
    expect(match("$.active")).toBe(true)
    expect(match("$.a\\.b")).toEqual({ 0: "zero" })
  })

  it("walks a root array and a nested array index", () => {
    const root: unknown = [{ name: "Ada" }, { name: "Grace" }]
    expect(evaluateJsonPath(root, parseJsonPath("$[0].name"))).toEqual({
      matched: true,
      value: "Ada",
    })
    expect(evaluateJsonPath([[1, 2], [3]], parseJsonPath("$[1][0]"))).toEqual({
      matched: true,
      value: 3,
    })
  })

  it("reports a valid query with no match instead of throwing", () => {
    const queries = [
      "$.missing",
      "$.team[2]",
      "$.team.name",
      "$.active[0]",
      "$.team[0].name.first",
      "$.constructor",
      "$.__proto__",
    ]
    for (const query of queries) {
      expect(evaluateJsonPath(document, parseJsonPath(query)), query).toEqual({ matched: false })
    }
  })

  it("reads own __proto__ data without touching the prototype", () => {
    const source: unknown = JSON.parse('{"__proto__":{"polluted":true}}')
    const result = evaluateJsonPath(source, parseJsonPath("$.__proto__.polluted"))
    expect(result).toEqual({ matched: true, value: true })
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined()
  })

  it("rejects unsupported JSONPath features with a clear error", () => {
    const cases: ReadonlyArray<readonly [string, RegExp]> = [
      ["", /Enter a JSONPath/u],
      ["team", /start with \$/u],
      ["$.", /end with a dot/u],
      ["$..name", /Recursive descent/u],
      ["$.*", /Wildcards/u],
      ["$.team[*]", /Wildcards/u],
      ["$.team[?(@.name)]", /Filter expressions/u],
      ["$.team[0:1]", /Slices/u],
      ["$.team[0,1]", /Unions/u],
      ["$.team[-1]", /Negative array indexes/u],
      ["$.team[01]", /leading zeros/u],
      ["$.team[abc]", /not supported/u],
      ["$['unclosed]", /not closed/u],
      ["$.team[0]name", /Unexpected "n"/u],
    ]
    for (const [query, message] of cases) {
      expect(() => parseJsonPath(query), query).toThrow(PathError)
      expect(() => parseJsonPath(query), query).toThrow(message)
    }
  })
})
